// 加速度センサーを購読し、伏せ／表向きの「確定した変化」を通知するフック。
// 符号としきい値は、伏せの設定（calibrate 画面）で測った z から決める。

import { Accelerometer } from 'expo-sensors';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { CONFIG } from '@/config';
import { FaceDownDetector, faceDownParams, type Orientation } from '@/logic/faceDownDetector';
import { useSettings } from '@/services/ServicesProvider';

/** 伏せ判定に使う符号としきい値（伏せの設定の結果を反映したもの） */
export function useFaceDownParams() {
  const [settings] = useSettings();
  const p = faceDownParams(
    settings.calibratedZ,
    {
      downThreshold: CONFIG.faceDown.downThreshold,
      upThreshold: CONFIG.faceDown.upThreshold,
      defaultZSign: settings.zSign,
    },
    CONFIG.calibration.downRatio,
  );
  return { ...p, calibrated: settings.calibratedZ !== null };
}

interface Options {
  enabled: boolean;
  /**
   * 検知を始めるときの「確定済み」の向き。'faceDown' にすると、
   * 一度持ち上げて表向きになるまで FACE_DOWN を出さない（伏せたままの再開始を防ぐ）。
   */
  initial?: Orientation;
  onChange: (o: Orientation) => void;
}

export function useFaceDown({ enabled, initial = 'faceUp', onChange }: Options) {
  const { zSign, downThreshold, upThreshold } = useFaceDownParams();
  const [available, setAvailable] = useState<boolean | null>(null);
  const [orientation, setOrientation] = useState<Orientation>('faceUp');
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    if (!enabled) return;
    let sub: { remove(): void } | null = null;
    let cancelled = false;
    const detector = new FaceDownDetector({ downThreshold, upThreshold, holdMs: CONFIG.faceDown.holdMs });
    detector.reset(initial);
    let appActive = AppState.currentState === 'active';
    const appSub = AppState.addEventListener('change', state => {
      appActive = state === 'active';
      // 復帰後は実際のセンサー値で再判定。アプリ外では集中を再開しない。
      detector.reset(initial);
    });

    Accelerometer.isAvailableAsync().then((ok) => {
      if (cancelled) return;
      setAvailable(ok);
      if (!ok) return;
      Accelerometer.setUpdateInterval(CONFIG.faceDown.sampleMs);
      sub = Accelerometer.addListener(({ z }) => {
        if (!appActive) return;
        const changed = detector.update(z * zSign, Date.now());
        if (changed) {
          setOrientation(changed);
          onChangeRef.current(changed);
        }
      });
    }).catch(() => { if (!cancelled) setAvailable(false); });

    return () => {
      cancelled = true;
      sub?.remove();
      appSub.remove();
    };
  }, [enabled, zSign, downThreshold, upThreshold, initial]);

  return { available, orientation };
}

/** 設定画面・伏せの設定画面でセンサーの生の値を見るためのフック */
export function useAccelerometerValues(enabled: boolean, intervalMs = 200) {
  const [v, setV] = useState({ x: 0, y: 0, z: 0 });
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let sub: { remove(): void } | null = null;
    Accelerometer.isAvailableAsync().then(ok => {
      if (cancelled || !ok) return;
      Accelerometer.setUpdateInterval(intervalMs);
      sub = Accelerometer.addListener(({ x, y, z }) => setV({ x, y, z }));
    }).catch(() => {});
    return () => { cancelled = true; sub?.remove(); };
  }, [enabled, intervalMs]);
  return v;
}
