// 機能ごとのインターフェース。画面はこれだけを使い、実装（モック／本物）は差し替え可能。

import type { BraceletCommand, BraceletState, GroupInfo, MemberStat } from '@/types';

export interface TodayReport {
  displayName: string;
  todayFocusMinutes: number;
  todaySessions: number;
}

export interface GroupService {
  readonly kind: 'mock' | 'firebase';
  createGroup(name: string, displayName: string): Promise<GroupInfo>;
  joinGroup(inviteCode: string, displayName: string): Promise<GroupInfo>;
  leaveGroup(groupId: string): Promise<void>;
  /** メンバー一覧を購読する。戻り値を呼ぶと購読をやめる */
  subscribeMembers(groupId: string, onChange: (members: MemberStat[]) => void): () => void;
  /** 自分の今日の値を送る */
  reportToday(groupId: string, report: TodayReport): Promise<void>;
}

export interface BraceletService {
  readonly kind: 'mock' | 'ble';
  getState(): BraceletState;
  subscribe(onChange: (s: BraceletState) => void): () => void;
  /** 出力はすべて模擬出力。stopOutput は最優先で送ること */
  send(cmd: BraceletCommand): void;
}
