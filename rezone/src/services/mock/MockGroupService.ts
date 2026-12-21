// Firebase を設定していなくても画面を作れるようにするための、端末内だけで動くモック。

import type { GroupInfo, MemberStat } from '@/types';
import type { GroupService, TodayReport } from '../interfaces';

const FAKE_MEMBERS = [
  { uid: 'fake-1', displayName: 'しまだ', todayFocusMinutes: 75, todaySessions: 3 },
  { uid: 'fake-2', displayName: 'おか', todayFocusMinutes: 40, todaySessions: 2 },
  { uid: 'fake-3', displayName: 'すがはら', todayFocusMinutes: 15, todaySessions: 1 },
];

export class MockGroupService implements GroupService {
  readonly kind = 'mock' as const;
  private groups = new Map<string, { name: string; members: Map<string, Omit<MemberStat, 'isMe'>> }>();
  private listeners = new Map<string, Set<(m: MemberStat[]) => void>>();
  private readonly myUid = 'me';

  async createGroup(name: string, displayName: string): Promise<GroupInfo> {
    const id = randomCode();
    const members = new Map<string, Omit<MemberStat, 'isMe'>>();
    FAKE_MEMBERS.forEach((m) => members.set(m.uid, { ...m }));
    members.set(this.myUid, { uid: this.myUid, displayName, todayFocusMinutes: 0, todaySessions: 0 });
    this.groups.set(id, { name, members });
    return { id, name };
  }

  async joinGroup(inviteCode: string, displayName: string): Promise<GroupInfo> {
    const code = inviteCode.trim().toUpperCase();
    // モックではどんなコードでも参加できる（存在しなければ作る）
    if (!this.groups.has(code)) {
      const members = new Map<string, Omit<MemberStat, 'isMe'>>();
      FAKE_MEMBERS.forEach((m) => members.set(m.uid, { ...m }));
      this.groups.set(code, { name: `グループ ${code}`, members });
    }
    const g = this.groups.get(code)!;
    g.members.set(this.myUid, { uid: this.myUid, displayName, todayFocusMinutes: 0, todaySessions: 0 });
    this.emit(code);
    return { id: code, name: g.name };
  }

  async leaveGroup(groupId: string): Promise<void> {
    this.groups.get(groupId)?.members.delete(this.myUid);
    this.emit(groupId);
  }

  subscribeMembers(groupId: string, onChange: (m: MemberStat[]) => void): () => void {
    if (!this.groups.has(groupId)) {
      // アプリ再起動後などでメモリにない場合は作り直す
      const members = new Map<string, Omit<MemberStat, 'isMe'>>();
      FAKE_MEMBERS.forEach((m) => members.set(m.uid, { ...m }));
      this.groups.set(groupId, { name: `グループ ${groupId}`, members });
    }
    const set = this.listeners.get(groupId) ?? new Set();
    set.add(onChange);
    this.listeners.set(groupId, set);
    onChange(this.snapshot(groupId));
    return () => set.delete(onChange);
  }

  async reportToday(groupId: string, report: TodayReport): Promise<void> {
    const g = this.groups.get(groupId);
    if (!g) return;
    g.members.set(this.myUid, { uid: this.myUid, ...report });
    this.emit(groupId);
  }

  private snapshot(groupId: string): MemberStat[] {
    const g = this.groups.get(groupId);
    if (!g) return [];
    return [...g.members.values()]
      .map((m) => ({ ...m, isMe: m.uid === this.myUid }))
      .sort((a, b) => b.todayFocusMinutes - a.todayFocusMinutes);
  }

  private emit(groupId: string) {
    const snap = this.snapshot(groupId);
    this.listeners.get(groupId)?.forEach((l) => l(snap));
  }
}

export function randomCode(len = 6): string {
  // 紛らわしい文字（0/O, 1/I）を除く
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < len; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}
