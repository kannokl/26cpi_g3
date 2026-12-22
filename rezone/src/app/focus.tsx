// フォーカス画面：伏せ検知で計測し、持ち上げたら中断。
// 終了は「日報を書いて終了」・緊急終了・時間到達。
// 中断は 1 回のフォーカスで合計 CONFIG.focus.pauseLimitSec（5 分）まで。残りをカウントダウン表示し、
// 使い切ると中断中は罰（画面演出は常に、振動・音は設定で選択）。

import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ShockEffect } from '@/components/ShockEffect';
import { colors } from '@/components/ui';
import { CONFIG } from '@/config';
import { useFocusSession } from '@/hooks/useFocusSession';
import { usePauseAlert } from '@/hooks/usePauseAlert';
import { usePenalty } from '@/hooks/usePenalty';
import { formatClock } from '@/logic/date';
import { remainingSeconds } from '@/logic/focusMachine';
import { useSettings } from '@/services/ServicesProvider';
import type { EndReason, ExitReport } from '@/types';
import { Avatar } from '@/components/Avatar';

const REASON_TEXT: Record<EndReason, string> = {
  completed: '達成しました',
  manual: '途中で終了しました',
  emergency: '緊急終了しました',
  braceletLost: '腕輪が切断されたため終了しました',
};

/** 空白を除いた文字数（絵文字なども 1 文字として数える） */
function countChars(s: string): number {
  return [...s.replace(/\s/g, '')].length;
}

export default function FocusScreen() {
  const params = useLocalSearchParams<{ minutes?: string }>();
  const minutes = Math.max(1, Number(params.minutes ?? 25) || 25);
  const { state, end } = useFocusSession(minutes);
  const [settings] = useSettings();
  const [writingReport, setWritingReport] = useState(false);

  // 日報を書いている間は罰を出さない（書き終えるのに 30 秒ほどかかるため）
  const { pausedSec, totalSec, leftSec, limitSec, overLimit, penaltyActive } = usePauseAlert(state, {
    suppressed: writingReport,
  });
  const limitMin = Math.round(limitSec / 60);
  usePenalty(penaltyActive, settings.penalties);

  if (state.phase === 'finished') {
    return (
      <SafeAreaView style={styles.root}>
        <View style={{ alignSelf: 'flex-end' }}><Avatar avatar={settings.avatar} size={36} /></View>
        <View style={styles.center}>
          <Text style={styles.heading}>{REASON_TEXT[state.endReason ?? 'manual']}</Text>
          <Text style={styles.clock}>{formatClock(state.focusedSeconds)}</Text>
          <Text style={styles.note}>
            フォーカスした時間 ／ 中断 {state.interruptions} 回（合計 {formatClock(state.pausedSeconds)}）
          </Text>
        </View>
        <Pressable style={styles.primaryBtn} onPress={() => router.back()}>
          <Text style={styles.primaryBtnText}>ホームへ戻る</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  if (writingReport) {
    return (
      <ExitReportForm
        onCancel={() => setWritingReport(false)}
        onSubmit={(report) => {
          setWritingReport(false);
          end('manual', report);
        }}
      />
    );
  }

  const message =
    state.phase === 'waiting'
      ? 'スマホを画面を下にして置いてください'
      : state.phase === 'running'
        ? 'フォーカス中'
        : overLimit
          ? `中断の合計が ${limitMin} 分を超えました！\nすぐに伏せて再開しましょう`
          : '中断中：もう一度伏せると再開します';

  // 画面演出は常に出す（振動・音だけ設定で選ぶ）
  const showShock = penaltyActive;

  return (
    <ShockEffect active={showShock}>
      <SafeAreaView
        style={[styles.root, state.phase === 'paused' && { backgroundColor: overLimit ? '#141A3A' : '#3A1F24' }]}
      >
        <View style={{ alignSelf: 'flex-end' }}><Avatar avatar={settings.avatar} size={36} /></View>
        <View style={styles.center}>
          <Text style={styles.heading}>{message}</Text>
          <Text style={styles.clock}>{formatClock(remainingSeconds(state))}</Text>
          <Text style={styles.note}>
            残り時間 ／ 予定 {minutes} 分 ／ 中断 {state.interruptions} 回
          </Text>
          {state.phase === 'waiting' && (
            <Text style={styles.limitInfo}>
              中断できるのは合計 {limitMin} 分まで{'\n'}超えると中断中にペナルティが始まります
            </Text>
          )}
          {state.phase === 'running' && (
            <Text style={styles.note}>
              {leftSec > 0 ? `中断できる残り ${formatClock(Math.ceil(leftSec))}` : `中断の上限 ${limitMin} 分を使い切りました`}
            </Text>
          )}
          {state.phase === 'paused' &&
            (overLimit ? (
              <Text style={styles.pausedAlert}>
                上限を {formatClock(totalSec - limitSec)} 超過（今回の中断 {formatClock(pausedSec)}）
              </Text>
            ) : (
              <View style={styles.countdown} accessibilityLabel={`中断できる残り ${formatClock(Math.ceil(leftSec))}`}>
                <Text style={styles.countdownLabel}>中断できる残り</Text>
                <Text style={styles.countdownClock}>{formatClock(Math.ceil(leftSec))}</Text>
              </View>
            ))}
        </View>

        <View style={{ gap: 12 }}>
          <Pressable style={styles.endBtn} onPress={() => setWritingReport(true)}>
            <Text style={styles.endBtnText}>日報を書いて終了する</Text>
          </Pressable>
          <Pressable onPress={() => end('emergency')}>
            <Text style={styles.emergency}>緊急終了（電話・急用）</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </ShockEffect>
  );
}

/** 途中終了するための日報。両方の欄が最低文字数に達するまで終了できない */
function ExitReportForm({ onCancel, onSubmit }: { onCancel: () => void; onSubmit: (r: ExitReport) => void }) {
  const [done, setDone] = useState('');
  const [next, setNext] = useState('');
  const min = CONFIG.focus.exitReportMinChars;
  const doneCount = countChars(done);
  const nextCount = countChars(next);
  const ready = doneCount >= min && nextCount >= min;

  return (
    <SafeAreaView style={styles.root}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
          <Text style={styles.formTitle}>日報を書いて終了</Text>
          <Text style={styles.note}>
            途中で終了するには、今回の作業と次回の予定をそれぞれ {min} 文字以上書いてください。
          </Text>

          <View style={styles.field}>
            <Text style={styles.fieldLabel} nativeID="label-done">
              今回行った作業内容
            </Text>
            <TextInput
              style={styles.input}
              value={done}
              onChangeText={setDone}
              multiline
              placeholder="例：レポートの第2章を書いた。参考文献を3本読んだ"
              placeholderTextColor="#7F8AA6"
              accessibilityLabelledBy="label-done"
            />
            <Text style={[styles.counter, doneCount >= min && styles.counterOk]}>
              {doneCount} / {min} 文字
            </Text>
          </View>

          <View style={styles.field}>
            <Text style={styles.fieldLabel} nativeID="label-next">
              次回行う予定の作業内容
            </Text>
            <TextInput
              style={styles.input}
              value={next}
              onChangeText={setNext}
              multiline
              placeholder="例：第3章の実験結果をまとめ、図を2枚作る"
              placeholderTextColor="#7F8AA6"
              accessibilityLabelledBy="label-next"
            />
            <Text style={[styles.counter, nextCount >= min && styles.counterOk]}>
              {nextCount} / {min} 文字
            </Text>
          </View>

          <Pressable
            style={[styles.primaryBtn, !ready && { opacity: 0.4 }]}
            disabled={!ready}
            accessibilityState={{ disabled: !ready }}
            onPress={() => onSubmit({ done: done.trim(), next: next.trim() })}
          >
            <Text style={styles.primaryBtnText}>日報を保存して終了</Text>
          </Pressable>
          <Pressable style={styles.secondaryBtn} onPress={onCancel}>
            <Text style={styles.endBtnText}>フォーカスに戻る</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.focusBg, padding: 24, justifyContent: 'space-between' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  heading: { color: colors.focusText, fontSize: 18, textAlign: 'center' },
  clock: { color: colors.focusText, fontSize: 72, fontWeight: '200', fontVariant: ['tabular-nums'] },
  note: { color: '#9AA6C0', fontSize: 14, textAlign: 'center' },
  pausedAlert: { color: '#CFE4FF', fontSize: 18, fontWeight: '700', textAlign: 'center' },
  limitInfo: { color: colors.focusText, fontSize: 15, textAlign: 'center', lineHeight: 22 },
  countdown: { alignItems: 'center', gap: 2 },
  countdownLabel: { color: '#F2C9CF', fontSize: 14 },
  countdownClock: { color: '#FFE3E7', fontSize: 32, fontWeight: '600', fontVariant: ['tabular-nums'] },
  endBtn: { borderWidth: 1.5, borderColor: '#5A6A90', borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  endBtnText: { color: colors.focusText, fontSize: 16 },
  emergency: { color: '#9AA6C0', textAlign: 'center', fontSize: 14, textDecorationLine: 'underline' },
  primaryBtn: { backgroundColor: colors.primary, borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  primaryBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  secondaryBtn: { borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  form: { gap: 16, paddingBottom: 24 },
  formTitle: { color: colors.focusText, fontSize: 22, fontWeight: '700', textAlign: 'center' },
  field: { gap: 6 },
  fieldLabel: { color: colors.focusText, fontSize: 15, fontWeight: '600' },
  input: {
    minHeight: 96,
    borderWidth: 1,
    borderColor: '#5A6A90',
    borderRadius: 12,
    padding: 12,
    color: colors.focusText,
    fontSize: 16,
    textAlignVertical: 'top',
  },
  counter: { color: '#9AA6C0', fontSize: 13, textAlign: 'right' },
  counterOk: { color: '#7FD6A6' },
});
