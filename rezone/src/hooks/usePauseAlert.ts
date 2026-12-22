// 中断の残り時間と、罰を出すかを判定するフック。
// 1 回のフォーカスで中断してよい時間は合計 CONFIG.focus.pauseLimitSec（5 分）。伏せ直してもリセットしない。
// 合計が上限に達したら、それ以降の中断中は penaltyActive=true になる。
// 罰の中身（画面演出・振動・音）は usePenalty / ShockEffect が受け持つ。

import { useEffect, useState } from 'react';
import { CONFIG } from '@/config';
import { currentPauseSeconds, pauseAllowanceLeft, totalPausedSeconds, type FocusState } from '@/logic/focusMachine';

interface Options {
  /** true の間は罰を出さない（例：終了用の日報を書いている間） */
  suppressed?: boolean;
}

export function usePauseAlert(state: FocusState, { suppressed = false }: Options = {}) {
  const [now, setNow] = useState(() => Date.now());

  // 中断中だけ 1 秒ごとに時刻を進める（カウントダウン表示のため）
  useEffect(() => {
    if (state.phase !== 'paused') return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [state.phase, state.pausedAt]);

  // paused 以外では now が古いままになるので、その間は記録済みの合計だけを見る
  const t = state.phase === 'paused' ? now : 0;
  const limitSec = CONFIG.focus.pauseLimitSec;
  const totalSec = totalPausedSeconds(state, t);
  const leftSec = pauseAllowanceLeft(state, t, limitSec);
  const overLimit = state.phase === 'paused' && leftSec <= 0;

  return {
    /** 今の中断が続いている秒数 */
    pausedSec: currentPauseSeconds(state, t),
    /** このフォーカスで中断した合計秒数 */
    totalSec,
    /** 中断できる残り秒数（カウントダウン表示用） */
    leftSec,
    limitSec,
    overLimit,
    penaltyActive: overLimit && !suppressed,
  };
}
