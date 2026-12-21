// 中断が長引いたかを判定するフック。
// 中断（paused）が CONFIG.focus.shockEffectAfterSec を超えたら penaltyActive=true にする。
// 罰の中身（画面演出・振動・音）は usePenalty / ShockEffect が受け持つ。

import { useEffect, useState } from 'react';
import { CONFIG } from '@/config';
import { pausedSeconds, type FocusState } from '@/logic/focusMachine';

interface Options {
  /** true の間は罰を出さない（例：終了用の日報を書いている間） */
  suppressed?: boolean;
}

export function usePauseAlert(state: FocusState, { suppressed = false }: Options = {}) {
  const [now, setNow] = useState(() => Date.now());

  // 中断中だけ 1 秒ごとに時刻を進める
  useEffect(() => {
    if (state.phase !== 'paused') return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [state.phase, state.pausedAt]);

  const pausedSec = pausedSeconds(state, now);
  const overLimit = state.phase === 'paused' && pausedSec >= CONFIG.focus.shockEffectAfterSec;

  return { pausedSec, overLimit, penaltyActive: overLimit && !suppressed };
}
