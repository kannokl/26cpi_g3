// フォーカスモードの実行を受け持つフック。
// 状態遷移は focusReducer（純粋関数）に任せ、ここではセンサー・アプリ状態・タイマー・保存などの副作用だけを扱う。

import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useReducer, useRef } from 'react';
import { AppState } from 'react-native';
import { focusReducer, initialFocusState } from '@/logic/focusMachine';
import { useServices, useSettings } from '@/services/ServicesProvider';
import type { EndReason, ExitReport } from '@/types';
import { useFaceDown } from './useFaceDown';

const KEEP_AWAKE_TAG = 'rezone-focus';

export function useFocusSession(minutes: number) {
  const { bracelet, logs } = useServices();
  const [settings] = useSettings();
  const [state, dispatch] = useReducer(focusReducer, initialFocusState);
  const savedRef = useRef(false);
  const reportRef = useRef<ExitReport | undefined>(undefined);

  const active = state.phase === 'waiting' || state.phase === 'running' || state.phase === 'paused';

  // 開始
  useEffect(() => {
    savedRef.current = false;
    reportRef.current = undefined;
    dispatch({ type: 'START', minutes, now: Date.now() });
  }, [minutes]);

  // 伏せ検知
  useFaceDown({
    enabled: active,
    zSign: settings.zSign,
    onChange: (o) => dispatch({ type: o === 'faceDown' ? 'FACE_DOWN' : 'FACE_UP', now: Date.now() }),
  });

  // 1 秒ごとに経過時間を進める
  useEffect(() => {
    if (state.phase !== 'running') return;
    const id = setInterval(() => dispatch({ type: 'TICK', now: Date.now() }), 1000);
    return () => clearInterval(id);
  }, [state.phase]);

  // アプリから離れたら中断として数える
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') dispatch({ type: 'APP_BACKGROUND', now: Date.now() });
    });
    return () => sub.remove();
  }, []);

  // フォーカス中は画面を自動ロックさせない
  useEffect(() => {
    if (!active) return;
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
    return () => {
      deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
    };
  }, [active]);

  // 腕輪へのイベント（モックではログのみ・模擬出力）
  const prevPhase = useRef(state.phase);
  useEffect(() => {
    const prev = prevPhase.current;
    prevPhase.current = state.phase;
    if (prev === 'waiting' && state.phase === 'running') bracelet.send('focusStart');
    if (prev === 'running' && state.phase === 'paused') {
      bracelet.send('focusBroken');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    }
  }, [state.phase, bracelet]);

  // 腕輪が切断されたら安全のため終了
  useEffect(() => {
    if (!active) return;
    return bracelet.subscribe((s) => {
      if (s.kind === 'disconnected') dispatch({ type: 'END', reason: 'braceletLost', now: Date.now() });
    });
  }, [active, bracelet]);

  // 終了処理（どの終わり方でも必ずここを通る）
  useEffect(() => {
    if (state.phase !== 'finished' || savedRef.current) return;
    savedRef.current = true;
    bracelet.send('stopOutput'); // ① 出力停止を最優先
    if (state.endReason === 'completed') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
    logs.add({
      id: `${state.startedAt}`,
      startedAt: state.startedAt ?? Date.now(),
      endedAt: state.endedAt ?? Date.now(),
      plannedMinutes: minutes,
      focusedSeconds: state.focusedSeconds,
      pausedSeconds: state.pausedSeconds,
      interruptions: state.interruptions,
      endReason: state.endReason ?? 'manual',
      ...(reportRef.current ? { report: reportRef.current } : {}),
    });
  }, [state, bracelet, logs, minutes]);

  // 画面を閉じたときなどの保険：出力を止める
  useEffect(() => () => bracelet.send('stopOutput'), [bracelet]);

  /** 終了する。途中終了（manual）のときは日報を一緒に渡して記録に残す */
  const end = useCallback((reason: EndReason, report?: ExitReport) => {
    reportRef.current = report;
    dispatch({ type: 'END', reason, now: Date.now() });
  }, []);

  return { state, end };
}
