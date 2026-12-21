// 連続日数：予定時間を達成（completed）した日が何日続いているかを数える。
// React に依存しない純粋な関数（CLAUDE.md の構成ルール）。

import type { FocusSessionRecord } from '@/types';
import { todayKey } from '@/logic/date';

/**
 * 達成した日の連続日数。日付は端末のローカル時刻で、記録の開始時刻（startedAt）の日に数える。
 * 今日まだ達成していなくても、昨日まで続いていれば途切れていない扱いにする（昨日から数える）。
 */
export function countStreak(sessions: readonly FocusSessionRecord[], now: Date = new Date()): number {
  const days = new Set(
    sessions.filter((s) => s.endReason === 'completed').map((s) => todayKey(new Date(s.startedAt))),
  );

  // 日付を 1 日ずつ戻す（月末・年末も Date が処理する）
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!days.has(todayKey(cursor))) cursor.setDate(cursor.getDate() - 1);

  let count = 0;
  while (days.has(todayKey(cursor))) {
    count += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return count;
}
