// フォーカスモードの状態遷移（純粋な reducer）。
// 画面やセンサーから来たイベントを受け取り、次の状態を返すだけ。副作用は持たない。

import type { EndReason, FocusPhase } from '@/types';

export interface FocusState {
  phase: FocusPhase;
  plannedSeconds: number;
  focusedSeconds: number; // running の間だけ増える
  /** 終わった中断の合計秒数（今続いている中断は含まない。合計は totalPausedSeconds() で出す） */
  pausedSeconds: number;
  interruptions: number;
  startedAt: number | null;
  endedAt: number | null;
  lastTick: number | null; // running 中の最後の時刻
  pausedAt: number | null; // paused になった時刻（paused 以外では null）
  endReason: EndReason | null;
}

export type FocusEvent =
  | { type: 'START'; minutes: number; now: number }
  | { type: 'FACE_DOWN'; now: number }
  | { type: 'FACE_UP'; now: number }
  | { type: 'APP_BACKGROUND'; now: number }
  | { type: 'TICK'; now: number }
  | { type: 'END'; reason: EndReason; now: number };

export const initialFocusState: FocusState = {
  phase: 'idle',
  plannedSeconds: 0,
  focusedSeconds: 0,
  pausedSeconds: 0,
  interruptions: 0,
  startedAt: null,
  endedAt: null,
  lastTick: null,
  pausedAt: null,
  endReason: null,
};

/** running 中の経過時間を focusedSeconds に足し込む */
function accumulate(s: FocusState, now: number): FocusState {
  if (s.phase !== 'running' || s.lastTick === null) return s;
  const add = Math.max(0, (now - s.lastTick) / 1000);
  return { ...s, focusedSeconds: s.focusedSeconds + add, lastTick: now };
}

/** paused 中なら、今の中断の長さを pausedSeconds に足し込む */
function closePause(s: FocusState, now: number): FocusState {
  if (s.phase !== 'paused' || s.pausedAt === null) return s;
  const add = Math.max(0, (now - s.pausedAt) / 1000);
  return { ...s, pausedSeconds: s.pausedSeconds + add, pausedAt: null };
}

function finish(s: FocusState, reason: EndReason, now: number): FocusState {
  const closed = closePause(s, now);
  return { ...closed, phase: 'finished', endReason: reason, endedAt: now, lastTick: null, pausedAt: null };
}

export function focusReducer(state: FocusState, ev: FocusEvent): FocusState {
  if (state.phase === 'finished' && ev.type !== 'START') return state;

  switch (ev.type) {
    case 'START':
      return {
        ...initialFocusState,
        phase: 'waiting',
        plannedSeconds: Math.max(1, Math.round(ev.minutes * 60)),
        startedAt: ev.now,
      };

    case 'FACE_DOWN':
      if (state.phase === 'waiting' || state.phase === 'paused') {
        return { ...closePause(state, ev.now), phase: 'running', lastTick: ev.now, pausedAt: null };
      }
      return state;

    case 'FACE_UP':
    case 'APP_BACKGROUND': {
      if (state.phase !== 'running') return state;
      const s = accumulate(state, ev.now);
      return { ...s, phase: 'paused', interruptions: s.interruptions + 1, lastTick: null, pausedAt: ev.now };
    }

    case 'TICK': {
      if (state.phase !== 'running') return state;
      const s = accumulate(state, ev.now);
      if (s.focusedSeconds >= s.plannedSeconds) {
        return finish({ ...s, focusedSeconds: s.plannedSeconds }, 'completed', ev.now);
      }
      return s;
    }

    case 'END': {
      if (state.phase === 'idle') return state;
      const s = accumulate(state, ev.now);
      return finish(s, ev.reason, ev.now);
    }
  }
}

/** 残り秒数（表示用） */
export function remainingSeconds(s: FocusState): number {
  return Math.max(0, Math.ceil(s.plannedSeconds - s.focusedSeconds));
}

/** 今の中断が続いている秒数（paused 以外は 0） */
export function currentPauseSeconds(s: FocusState, now: number): number {
  if (s.phase !== 'paused' || s.pausedAt === null) return 0;
  return Math.max(0, (now - s.pausedAt) / 1000);
}

/** このフォーカスで中断した合計秒数（今続いている中断も含む） */
export function totalPausedSeconds(s: FocusState, now: number): number {
  return s.pausedSeconds + currentPauseSeconds(s, now);
}

/** 中断できる残り秒数（合計の上限 limitSec から引く。0 未満にはしない） */
export function pauseAllowanceLeft(s: FocusState, now: number, limitSec: number): number {
  return Math.max(0, limitSec - totalPausedSeconds(s, now));
}
