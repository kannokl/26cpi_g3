import { Platform } from 'react-native';

// 閾値や時間はここにまとめる（ハードコードしない）。
export const CONFIG = {
  points: { focusPerMinute: 1, pausePenaltyPerMinute: 2, weeklyWinnerBonus: 100 },
  faceDown: {
    /** センサーの更新間隔 [ms] */
    sampleMs: 100,
    /** 伏せと判定する値（z を「伏せ方向が正」にそろえた後, 単位 g） */
    downThreshold: 0.85,
    /** 表向きと判定する値。down と up の間では状態を変えない（ヒステリシス） */
    upThreshold: 0.3,
    /** この時間続いたら状態を確定する [ms] */
    holdMs: 1500,
    /**
     * 伏せの設定（calibrate 画面）をする前に使う z の符号。
     * iOS は伏せると z ≒ +1、Android は z ≒ -1 になる想定。設定後は実測した値から決める。
     */
    defaultZSign: Platform.OS === 'ios' ? 1 : -1,
  },
  calibration: {
    /** 伏せの設定で「伏せている」とみなす |z| の下限 [g]。これより小さいと机が傾いているなどとして測り直す */
    minAbsZ: 0.7,
    /** 測定中の z のばらつき（最大−最小）がこれ以下なら「静止している」とみなす [g] */
    maxSpread: 0.08,
    /** 静止した伏せがこの時間続いたら測定を終える [ms] */
    holdMs: 2000,
    /** 伏せ判定のしきい値 = min(faceDown.downThreshold, 実測 |z| × この割合) */
    downRatio: 0.85,
  },
  focus: {
    /** ホーム画面に出す時間の候補 [分]（1 分は動作確認用） */
    presets: [1, 25, 50],
    /** ホーム画面で自由に入力できる時間の下限 [分] */
    customMinMinutes: 1,
    /** ホーム画面で自由に入力できる時間の上限 [分] */
    customMaxMinutes: 30,
    /** 途中終了するときの日報：「今回やったこと」「次回やること」それぞれの最低文字数（空白は数えない）。合計で 30 秒ほどかかる量 */
    exitReportMinChars: 20,
    /** ホーム画面を開いたまま伏せたときに自動で始めるフォーカスの長さ [分] */
    autoStartMinutes: 25,
    /** 1 回のフォーカスで中断してよい時間の合計 [秒]。伏せ直してもリセットしない。超えると中断中は罰（画面演出・振動・音） */
    pauseLimitSec: 300,
    /** 罰の振動を繰り返す間隔 [ms] */
    penaltyVibrationIntervalMs: 1200,
    /** 罰の音量（0〜1） */
    penaltySoundVolume: 0.6,
  },
  group: {
    /** グループに自分の値を送る間隔 [ms] */
    reportIntervalMs: 60_000,
  },
} as const;
