import AsyncStorage from '@react-native-async-storage/async-storage';
import type { GroupInfo, MemberStat } from '@/types';
import type { GroupService, TodayReport } from '../interfaces';
import { DEFAULT_AVATAR } from '@/logic/avatar';
import { weekKey } from '@/logic/week';
import { CONFIG } from '@/config';
type MockWeek = { members: Record<string, MemberStat>; finalized: boolean };
type MockGroup = { name: string; weeks: Record<string, MockWeek> };
const KEY = 'rezone.mockGroups.v2';
export class MockGroupService implements GroupService {
  readonly kind = 'mock' as const;
  private groups: Record<string, MockGroup> = {};
  private listeners = new Set<() => void>();
  private ready = AsyncStorage.getItem(KEY).then(raw => { if (raw) this.groups = JSON.parse(raw); }).catch(() => {});
  private async save() { await AsyncStorage.setItem(KEY, JSON.stringify(this.groups)); this.listeners.forEach(l => l()); }
  private week(group: MockGroup, key: string) {
    group.weeks[key] ??= { finalized: false, members: {} }; return group.weeks[key];
  }
  private finalize() {
    for (const g of Object.values(this.groups)) for (const [key, w] of Object.entries(g.weeks)) {
      if (key >= weekKey() || w.finalized) continue;
      const participants = Object.values(w.members).filter(m => m.weeklySessions > 0);
      const best = Math.max(...participants.map(m => m.weeklyPoints));
      participants.filter(m => m.weeklyPoints === best).forEach(m => { m.bonusPoints = CONFIG.points.weeklyWinnerBonus; }); w.finalized = true;
    }
  }
  async createGroup(name: string, displayName: string): Promise<GroupInfo> {
    await this.ready; let id = randomCode(); while (this.groups[id]) id = randomCode();
    this.groups[id] = { name, weeks: {} }; const w = this.week(this.groups[id], weekKey());
    ['しまだ', 'おか', 'すがはら'].forEach((n, i) => {
      w.members[`fake-${i}`] = { ...emptyMember(`fake-${i}`, n), weeklyPoints: 75 - i * 25, weeklyFocusSeconds: (75 - i * 25) * 60, weeklySessions: 3 - i, weeklyEmergencyStops: i };
    });
    w.members.me = emptyMember('me', displayName); await this.save(); return { id, name };
  }
  async joinGroup(inviteCode: string, displayName: string): Promise<GroupInfo> {
    await this.ready; const id = inviteCode.trim().toUpperCase();
    this.groups[id] ??= { name: `グループ ${id}`, weeks: {} };
    this.week(this.groups[id], weekKey()).members.me ??= emptyMember('me', displayName);
    await this.save(); return { id, name: this.groups[id].name };
  }
  async leaveGroup(groupId: string) { void groupId; /* 過去の週次結果は残す */ }
  subscribeMembers(groupId: string, onChange: (m: MemberStat[]) => void, key = weekKey(), onError?: (e: Error) => void) {
    let cancelled = false;
    const emit = () => { if (!cancelled) onChange(Object.values(this.groups[groupId]?.weeks[key]?.members ?? {})); };
    this.listeners.add(emit); this.ready.then(() => { emit(); }).catch(onError);
    return () => { cancelled = true; this.listeners.delete(emit); };
  }
  async reportToday(groupId: string, r: TodayReport) {
    await this.ready; this.groups[groupId] ??= { name: `グループ ${groupId}`, weeks: {} };
    const g = this.groups[groupId]; const w = this.week(g, r.weekKey);
    if (!w.finalized) w.members.me = { ...emptyMember('me', r.displayName), ...r, isMe: true };
    for (const week of Object.values(g.weeks)) if (week.members.me) { week.members.me.avatar = r.avatar; week.members.me.displayName = r.displayName; }
    this.finalize(); await this.save();
  }
}
function emptyMember(uid: string, displayName: string): MemberStat {
  return { uid, displayName, isMe: uid === 'me', avatar: DEFAULT_AVATAR, todayFocusMinutes: 0, todaySessions: 0,
    weeklyPoints: 0, weeklyFocusSeconds: 0, weeklyEmergencyStops: 0, weeklySessions: 0, bonusPoints: 0 };
}
export function randomCode(len = 6): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}
