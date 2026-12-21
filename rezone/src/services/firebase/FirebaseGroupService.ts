// Firestore を使ったグループ共有。
//
// データ構造:
//   groups/{招待コード}                  { name, createdAt, createdBy }
//   groups/{招待コード}/members/{uid}    { displayName, todayFocusMinutes, todaySessions, date, updatedAt }
//
// 共有するのは「フォーカスした合計時間と回数」だけ（アプリ別の使用状況は共有しない）。

import { signInAnonymously } from 'firebase/auth';
import {
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  collection,
} from 'firebase/firestore';
import type { GroupInfo, MemberStat } from '@/types';
import { todayKey } from '@/logic/date';
import type { GroupService, TodayReport } from '../interfaces';
import { randomCode } from '../mock/MockGroupService';
import { getFirebase } from './firebase';

export class FirebaseGroupService implements GroupService {
  readonly kind = 'firebase' as const;

  private async uid(): Promise<string> {
    const { auth } = getFirebase();
    if (auth.currentUser) return auth.currentUser.uid;
    const cred = await signInAnonymously(auth);
    return cred.user.uid;
  }

  async createGroup(name: string, displayName: string): Promise<GroupInfo> {
    const { db } = getFirebase();
    const uid = await this.uid();
    // 招待コードの重複を避ける
    let code = randomCode();
    for (let i = 0; i < 5 && (await getDoc(doc(db, 'groups', code))).exists(); i++) {
      code = randomCode();
    }
    await setDoc(doc(db, 'groups', code), { name, createdAt: serverTimestamp(), createdBy: uid });
    await this.writeMember(code, uid, { displayName, todayFocusMinutes: 0, todaySessions: 0 });
    return { id: code, name };
  }

  async joinGroup(inviteCode: string, displayName: string): Promise<GroupInfo> {
    const { db } = getFirebase();
    const uid = await this.uid();
    const code = inviteCode.trim().toUpperCase();
    const snap = await getDoc(doc(db, 'groups', code));
    if (!snap.exists()) throw new Error('グループが見つかりません。招待コードを確認してください。');
    await this.writeMember(code, uid, { displayName, todayFocusMinutes: 0, todaySessions: 0 });
    return { id: code, name: String(snap.data().name ?? code) };
  }

  async leaveGroup(groupId: string): Promise<void> {
    const { db } = getFirebase();
    const uid = await this.uid();
    await deleteDoc(doc(db, 'groups', groupId, 'members', uid));
  }

  subscribeMembers(groupId: string, onChange: (m: MemberStat[]) => void): () => void {
    const { db, auth } = getFirebase();
    let unsub: (() => void) | null = null;
    let cancelled = false;
    this.uid()
      .then(() => {
        if (cancelled) return;
        unsub = onSnapshot(
          collection(db, 'groups', groupId, 'members'),
          (qs) => {
            const today = todayKey();
            const myUid = auth.currentUser?.uid;
            const list: MemberStat[] = qs.docs.map((d) => {
              const v = d.data();
              const isToday = v.date === today; // 前日の値は 0 として扱う
              return {
                uid: d.id,
                displayName: String(v.displayName ?? '名無し'),
                todayFocusMinutes: isToday ? Number(v.todayFocusMinutes ?? 0) : 0,
                todaySessions: isToday ? Number(v.todaySessions ?? 0) : 0,
                isMe: d.id === myUid,
              };
            });
            list.sort((a, b) => b.todayFocusMinutes - a.todayFocusMinutes);
            onChange(list);
          },
          (err) => console.warn('[FirebaseGroup] subscribe error', err),
        );
      })
      .catch((err) => console.warn('[FirebaseGroup] sign-in error', err));
    return () => {
      cancelled = true;
      unsub?.();
    };
  }

  async reportToday(groupId: string, report: TodayReport): Promise<void> {
    const uid = await this.uid();
    await this.writeMember(groupId, uid, report);
  }

  private async writeMember(groupId: string, uid: string, r: TodayReport) {
    const { db } = getFirebase();
    await setDoc(
      doc(db, 'groups', groupId, 'members', uid),
      { ...r, date: todayKey(), updatedAt: serverTimestamp() },
      { merge: true },
    );
  }
}
