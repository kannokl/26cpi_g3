// 伏せの設定画面：実際にスマホを伏せてもらい、そのときの z を測って保存する。
// 保存した z から伏せ判定の符号（zSign）を決める。しきい値は固定（useFaceDown / faceDownParams）。
// 初回起動時に自動で開き（useCalibrationGate）、設定画面の「伏せの設定をやり直す」からも開ける。

import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Accelerometer } from 'expo-sensors';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, colors } from '@/components/ui';
import { CONFIG } from '@/config';
import { FaceDownCalibrator } from '@/logic/faceDownDetector';
import { useServices } from '@/services/ServicesProvider';
import { useAccelerometerValues } from '@/hooks/useFaceDown';

type Step = 'intro' | 'measuring' | 'done' | 'unavailable';

function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

export default function CalibrateScreen() {
  const { settings } = useServices();
  const [step, setStep] = useState<Step>('intro');
  const [progress, setProgress] = useState(0);
  const [measuredZ, setMeasuredZ] = useState<number | null>(null);
  const [faceUpZ, setFaceUpZ] = useState(0);
  const v = useAccelerometerValues(step === 'intro' || step === 'done', CONFIG.faceDown.sampleMs);
  const startMeasurement = () => {
    if (!Number.isFinite(v.z) || Math.abs(v.z) < CONFIG.calibration.minAbsZ) {
      Alert.alert('画面を上にして水平にしてください', 'スマホを画面が上になるよう水平に持つか、机に置いてから測定を始めてください。');
      return;
    }
    setFaceUpZ(v.z);
    setProgress(0);
    setStep('measuring');
  };
  // 開いた時点で未設定だったか（保存すると calibratedZ が入るので、最初に覚えておく）
  const [firstTime] = useState(() => settings.get().calibratedZ === null);
  useEffect(() => {
    let cancelled = false;
    Accelerometer.isAvailableAsync().then(ok => {
      if (!cancelled && !ok) setStep('unavailable');
    }).catch(() => { if (!cancelled) setStep('unavailable'); });
    return () => { cancelled = true; };
  }, []);

  // 測定：静止した伏せが CONFIG.calibration.holdMs 続いたら保存する
  useEffect(() => {
    if (step !== 'measuring') return;
    let sub: { remove(): void } | null = null;
    let cancelled = false;
    const calibrator = new FaceDownCalibrator({ ...CONFIG.calibration, faceUpZ });

    Accelerometer.isAvailableAsync().then((ok) => {
      if (cancelled) return;
      if (!ok) {
        setStep('unavailable');
        return;
      }
      Accelerometer.setUpdateInterval(CONFIG.faceDown.sampleMs);
      sub = Accelerometer.addListener(({ z }) => {
        const now = Date.now();
        const result = calibrator.update(z, now);
        setProgress(calibrator.progress(now));
        if (result === null) return;
        sub?.remove();
        sub = null;
        setMeasuredZ(result);
        settings.update({ calibratedZ: result, zSign: result > 0 ? 1 : -1 });
        // 伏せていて画面が見えないので、終わったことを振動で知らせる
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        setStep('done');
      });
    }).catch(() => { if (!cancelled) setStep('unavailable'); });

    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [step, settings, faceUpZ]);

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.center}>
        <Text style={styles.title}>伏せの設定</Text>

        {step === 'intro' && (
          <>
            <Text style={styles.body}>
              フォーカス中は、スマホを画面を下にして置きます。{'\n'}
              スマホごとにセンサーの向きが違うので、最初に一度だけ測ります。
            </Text>
            <View style={styles.steps}>
              <Text style={styles.stepText}>1. 画面を上にして水平に持ち、「測定をはじめる」を押す</Text>
              <Text style={styles.stepText}>2. いつも作業する机に、画面を下にして置く</Text>
              <Text style={styles.stepText}>3. 振動したら終わり。スマホを手に取る</Text>
            </View>
          </>
        )}

        {step === 'measuring' && (
          <>
            <Text style={styles.body}>
              スマホを画面を下にして置き、そのまま動かさないでください。{'\n'}
              {CONFIG.calibration.holdMs / 1000} 秒ほど静止すると終わり、振動でお知らせします。
            </Text>
            <View style={styles.bar} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}>
              <View style={[styles.barFill, { width: `${Math.round(progress * 100)}%` }]} />
            </View>
            <Text style={styles.sub}>{progress > 0 ? '測定中…' : '伏せて置くのを待っています'}</Text>
          </>
        )}

        {step === 'done' && (
          <>
            <Text style={styles.ok}>設定しました</Text>
            <Text style={styles.sub}>伏せたときの値 z = {measuredZ?.toFixed(2)}</Text>
            <Text style={styles.body}>この値をもとに、伏せているかを判定します。置き場所を変えて判定がおかしいときは、設定画面からやり直せます。</Text>
          </>
        )}

        {step === 'unavailable' && (
          <Text style={styles.body}>
            この端末では加速度センサーを使えないため、伏せの設定ができません。実機（iPhone の Expo Go など）で開いてください。
          </Text>
        )}
      </View>

      <View style={styles.footer}>
        {step === 'intro' && <Button title="測定をはじめる" onPress={startMeasurement} />}
        {step === 'measuring' && (
          <Button
            title="やめる"
            variant="outline"
            onPress={() => {
              setProgress(0);
              setStep('intro');
            }}
          />
        )}
        {step === 'done' && <Button title={firstTime ? 'はじめる' : '閉じる'} onPress={close} />}
        {step === 'done' && <Button title="もう一度測る" variant="outline" onPress={startMeasurement} />}
        {(step === 'unavailable' || (step === 'intro' && !firstTime)) && (
          <Button title="閉じる" variant="outline" onPress={close} />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, padding: 24 },
  center: { flex: 1, justifyContent: 'center', gap: 16 },
  title: { fontSize: 26, fontWeight: '700', color: colors.text, textAlign: 'center' },
  body: { fontSize: 16, lineHeight: 24, color: colors.text, textAlign: 'center' },
  steps: { gap: 8, backgroundColor: colors.card, borderRadius: 14, padding: 16 },
  stepText: { fontSize: 15, color: colors.text },
  sub: { fontSize: 14, color: colors.sub, textAlign: 'center' },
  ok: { fontSize: 22, fontWeight: '700', color: colors.ok, textAlign: 'center' },
  bar: { height: 10, borderRadius: 5, backgroundColor: colors.border, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: colors.primary },
  footer: { gap: 12 },
});
