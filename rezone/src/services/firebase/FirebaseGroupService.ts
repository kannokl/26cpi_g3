import { signInAnonymously } from 'firebase/auth';
import { collection, deleteDoc, doc, getDoc, onSnapshot, runTransaction, serverTimestamp, setDoc } from 'firebase/firestore';
import type { GroupInfo, MemberStat } from '@/types';
import { todayKey } from '@/logic/date';
import { DEFAULT_AVATAR, validAvatar } from '@/logic/avatar';
import { weekKey } from '@/logic/week';
import type { GroupService, TodayReport } from '../interfaces';
import { randomCode } from '../mock/MockGroupService';
import { getFirebase } from './firebase';

export class FirebaseGroupService implements GroupService {
  readonly kind = 'firebase' as const;
  private signingIn: Promise<string> | null = null;
  private async uid(): Promise<string> {
    const { auth } = getFirebase();
    if (auth.currentUser) return auth.currentUser.uid;
    this.signingIn ??= signInAnonymously(auth).then(c => c.user.uid).finally(() => { this.signingIn = null; });
    return this.signingIn;
  }
  async createGroup(name: string, displayName: string): Promise<GroupInfo> {
    const { db } = getFirebase();
    const uid = await this.uid();
    for (let i = 0; i < 8; i++) {
      const id = randomCode();
      const created = await runTransaction(db, async tx => {
        const ref = doc(db, 'groups', id);
        if ((await tx.get(ref)).exists()) return false;
        tx.set(ref, { name, createdAt: serverTimestamp(), createdBy: uid });
        tx.set(doc(ref, 'members', uid), { displayName, avatar: DEFAULT_AVATAR });
        return true;
      });
      if (created) return { id, name };
    }
    throw new Error('招待コードを作成できませんでした。もう一度お試しください。');
  }
  async joinGroup(inviteCode: string, displayName: string): Promise<GroupInfo> {
    const { db } = getFirebase();
    const uid = await this.uid();
    const code = inviteCode.trim().toUpperCase();
    const snap = await getDoc(doc(db, 'groups', code));
    if (!snap.exists()) throw new Error('グループが見つかりません。招待コードを確認してください。');
    await setDoc(doc(db, 'groups', code, 'members', uid), { displayName, avatar: DEFAULT_AVATAR }, { merge: true });
    return { id: code, name: String(snap.data().name ?? code) };
  }
  async leaveGroup(groupId: string) {
    const { db } = getFirebase();
    await deleteDoc(doc(db, 'groups', groupId, 'members', await this.uid()));
  }
  subscribeMembers(groupId: string, onChange: (m: MemberStat[]) => void, week = weekKey(), onError?: (e: Error) => void): () => void {
    const { db } = getFirebase();
    let cancelled = false;
    const stops: (() => void)[] = [];
    let profiles = new Map<string, Record<string, unknown>>();
    let stats = new Map<string, Record<string, unknown>>();
    let winners: string[] = [];
    let amount = 0;
    this.uid().then(uid => {
      if (cancelled) return;
      const emit = () => onChange([...new Set([...profiles.keys(), ...stats.keys()])].map(id => {
        const p = profiles.get(id) ?? {}; const s = stats.get(id) ?? {};
        return { uid: id, displayName: String(p.displayName ?? s.displayName ?? '名無し'), avatar: validAvatar(p.avatar ?? s.avatar), isMe: id === uid,
          todayFocusMinutes: p.date === todayKey() ? Number(p.todayFocusMinutes ?? 0) : 0,
          todaySessions: p.date === todayKey() ? Number(p.todaySessions ?? 0) : 0,
          weeklyPoints: Number(s.weeklyPoints ?? 0), weeklyFocusSeconds: Number(s.weeklyFocusSeconds ?? 0),
          weeklyEmergencyStops: Number(s.weeklyEmergencyStops ?? 0), weeklySessions: Number(s.weeklySessions ?? 0),
          bonusPoints: winners.includes(id) ? amount : 0 };
      }));
      stops.push(onSnapshot(collection(db, 'groups', groupId, 'members'), qs => { profiles = new Map(qs.docs.map(d => [d.id, d.data()])); emit(); }, onError));
      stops.push(onSnapshot(collection(db, 'groups', groupId, 'weeks', week, 'members'), qs => { stats = new Map(qs.docs.map(d => [d.id, d.data()])); emit(); }, onError));
      stops.push(onSnapshot(doc(db, 'groups', groupId, 'weeks', week), snap => {
        winners = snap.data()?.winnerUids ?? []; amount = Number(snap.data()?.bonusPoints ?? 0); emit();
      }, onError));
    }).catch(onError);
    return () => { cancelled = true; stops.forEach(stop => stop()); };
  }
  async reportToday(groupId: string, report: TodayReport) {
    const { db } = getFirebase(); const uid = await this.uid();
    const { weekKey: key, weeklyPoints, weeklyFocusSeconds, weeklyEmergencyStops, weeklySessions, ...profile } = report;
    await setDoc(doc(db, 'groups', groupId, 'members', uid), { ...profile, date: todayKey(), updatedAt: serverTimestamp() }, { merge: true });
    if (!weeklySessions && key !== weekKey()) return;
    await runTransaction(db, async tx => {
      const ref = doc(db, 'groups', groupId, 'weeks', key); const week = await tx.get(ref);
      if (week.data()?.finalized) return;
      if (!week.exists()) tx.set(ref, { weekKey: key, finalized: false });
      tx.set(doc(ref, 'members', uid), { displayName: report.displayName, avatar: report.avatar,
        weeklyPoints, weeklyFocusSeconds, weeklyEmergencyStops, weeklySessions, updatedAt: serverTimestamp() });
    });
  }
}
