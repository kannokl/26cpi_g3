// 機能ごとのインターフェース。画面はこれだけを使い、実装（モック／本物）は差し替え可能。

import type { Avatar, BraceletCommand, BraceletState, GroupInfo, MemberStat } from '@/types';

export interface TodayReport {
  displayName: string;
  avatar: Avatar;
  todayFocusMinutes: number;
  todaySessions: number;
  weekKey: string;
  weeklyPoints: number;
  weeklyFocusSeconds: number;
  weeklyEmergencyStops: number;
  weeklySessions: number;
}

export interface GroupService {
  readonly kind: 'mock' | 'firebase';
  createGroup(name: string, displayName: string): Promise<GroupInfo>;
  joinGroup(inviteCode: string, displayName: string): Promise<GroupInfo>;
  leaveGroup(groupId: string): Promise<void>;
  /** メンバー一覧を購読する。戻り値を呼ぶと購読をやめる */
  subscribeMembers(groupId: string, onChange: (members: MemberStat[]) => void, week?: string, onError?: (error: Error) => void): () => void;
  /** 日次集計・指定した週の集計・プロフィールを共有する（既存メソッド名を維持） */
  reportToday(groupId: string, report: TodayReport): Promise<void>;
}

export interface BraceletService {
  readonly kind: 'mock' | 'ble';
  getState(): BraceletState;
  subscribe(onChange: (s: BraceletState) => void): () => void;
  /** 出力はすべて模擬出力。stopOutput は最優先で送ること */
  send(cmd: BraceletCommand): void;
}
