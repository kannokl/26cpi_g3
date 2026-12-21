import { CONFIG } from '@/config';
import type { FocusSessionRecord } from '@/types';
import { weekKey } from './week';

/** 1セッションごとに端数切り捨て。中断は複数回の合計。負の点数も保持する。 */
export function sessionPoints(s: FocusSessionRecord): number {
  if (s.endReason === 'emergency') return 0;
  const finite = (v: number) => Number.isFinite(v) ? Math.max(0, v) : 0;
  return Math.floor(finite(s.focusedSeconds) / 60) * CONFIG.points.focusPerMinute
    - Math.floor(finite(s.pausedSeconds ?? 0) / 60) * CONFIG.points.pausePenaltyPerMinute;
}
export function summarizeWeek(sessions: readonly FocusSessionRecord[], key: string) {
  // 週をまたぐセッションは終了した週へ計上。開始時点では未保存のため。
  const list = sessions.filter(s => weekKey(s.endedAt) === key);
  return {
    weeklyPoints: list.reduce((v, s) => v + sessionPoints(s), 0),
    weeklyFocusSeconds: Math.floor(list.reduce((v, s) => v + s.focusedSeconds, 0)),
    weeklyEmergencyStops: list.filter(s => s.endReason === 'emergency').length,
    weeklySessions: list.length,
  };
}
