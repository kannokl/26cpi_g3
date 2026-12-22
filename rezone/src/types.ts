// アプリ全体で共有する型（画面担当と機能担当の「境界」）。
// 変更するときは画面担当・機能担当の両方で相談すること。

/** フォーカスセッションの段階 */
export type FocusPhase =
  | 'idle' // 未開始
  | 'waiting' // 開始済み。スマホが伏せられるのを待っている
  | 'running' // 伏せられていて計測中
  | 'paused' // 持ち上げた／アプリから離れたため中断中
  | 'finished'; // 終了

/** フォーカスが終わった理由 */
export type EndReason =
  | 'completed' // 予定時間を達成
  | 'manual' // 終了ボタン（日報を書いて終了）
  | 'emergency' // 緊急終了（罰なし扱い）
  | 'braceletLost'; // 腕輪の切断など異常による終了

/** 途中終了するときに書く日報 */
export interface ExitReport {
  done: string; // 今回行った作業内容
  next: string; // 次回行う予定の作業内容
}

/** 中断が長引いたときの罰の種類（すべて非通電。電流・電気刺激は扱わない） */
export type PenaltyKind = 'shockVisual' | 'vibration' | 'sound';

/** 保存するフォーカスの記録（1回分） */
export interface FocusSessionRecord {
  id: string;
  startedAt: number; // epoch ms
  endedAt: number; // epoch ms
  plannedMinutes: number;
  focusedSeconds: number; // 伏せていて計測された秒数
  /** 中断していた秒数の合計（ポイント計算の元）。この項目を足す前の古い記録には無いので 0 として扱う */
  pausedSeconds?: number;
  interruptions: number; // 持ち上げ・アプリ離脱の回数
  endReason: EndReason;
  /** 途中終了（manual）のときに書いた日報。それ以外の終わり方では無い */
  report?: ExitReport;
}

/** グループのメンバー表示用 */
export interface MemberStat {
  uid: string;
  displayName: string;
  todayFocusMinutes: number;
  todaySessions: number;
  isMe: boolean;
  avatar: Avatar;
  weeklyPoints: number;
  weeklyFocusSeconds: number;
  weeklyEmergencyStops: number;
  weeklySessions: number;
  bonusPoints: number;
}

export type Avatar = { kind: 'preset'; value: string } | { kind: 'photo'; value: string };

export interface GroupInfo {
  id: string; // 招待コードを兼ねる
  name: string;
}

/** 腕輪の状態（今はモックのみ） */
export type BraceletState =
  | { kind: 'disconnected' }
  | { kind: 'connecting' }
  | { kind: 'connected'; isWorn: boolean };

/** アプリ→腕輪のコマンド。出力はすべて模擬出力（人体への通電なし） */
export type BraceletCommand = 'focusStart' | 'focusBroken' | 'stopOutput';
