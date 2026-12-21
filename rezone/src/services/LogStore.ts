// フォーカスの記録を端末に保存する（AsyncStorage）。検証用に CSV でも出せる。

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FocusSessionRecord } from '@/types';
import { todayKey } from '@/logic/date';

const KEY = 'rezone.sessions.v1';

/** カンマ・改行・引用符を含む文字列を CSV の 1 項目として安全に書く */
function csvField(v: string): string {
  return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export class LogStore {
  private sessions: FocusSessionRecord[] = [];
  private loaded = false;
  private listeners = new Set<() => void>();

  async load() {
    if (this.loaded) return;
    try {
      const raw = await AsyncStorage.getItem(KEY);
      this.sessions = raw ? (JSON.parse(raw) as FocusSessionRecord[]) : [];
    } catch (e) {
      console.warn('[LogStore] load failed', e);
      this.sessions = [];
    }
    this.loaded = true;
    this.emit();
  }

  list(): FocusSessionRecord[] {
    return this.sessions;
  }

  subscribe(l: () => void) {
    this.listeners.add(l);
    return () => {
      this.listeners.delete(l);
    };
  }

  async add(r: FocusSessionRecord) {
    this.sessions = [r, ...this.sessions];
    await this.persist();
  }

  async clear() {
    this.sessions = [];
    await this.persist();
  }

  /** 今日の合計（フォーカスした分数・回数） */
  today(): { minutes: number; sessions: number; interruptions: number } {
    const key = todayKey();
    const todays = this.sessions.filter((s) => todayKey(new Date(s.startedAt)) === key);
    const sec = todays.reduce((a, s) => a + s.focusedSeconds, 0);
    return {
      minutes: Math.floor(sec / 60),
      sessions: todays.length,
      interruptions: todays.reduce((a, s) => a + s.interruptions, 0),
    };
  }

  toCsv(): string {
    const header = 'id,startedAt,endedAt,plannedMinutes,focusedSeconds,interruptions,endReason,reportDone,reportNext';
    const rows = this.sessions.map((s) =>
      [
        s.id,
        new Date(s.startedAt).toISOString(),
        new Date(s.endedAt).toISOString(),
        s.plannedMinutes,
        Math.round(s.focusedSeconds),
        s.interruptions,
        s.endReason,
        csvField(s.report?.done ?? ''),
        csvField(s.report?.next ?? ''),
      ].join(','),
    );
    return [header, ...rows].join('\n');
  }

  private async persist() {
    this.emit();
    try {
      await AsyncStorage.setItem(KEY, JSON.stringify(this.sessions));
    } catch (e) {
      console.warn('[LogStore] save failed', e);
    }
  }

  private emit() {
    this.listeners.forEach((l) => l());
  }
}
