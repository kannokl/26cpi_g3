// ユーザー設定（表示名、所属グループ、センサーの向き）を端末に保存する。

import AsyncStorage from '@react-native-async-storage/async-storage';
import { CONFIG } from '@/config';
import type { Avatar, GroupInfo, PenaltyKind } from '@/types';
import { validAvatar } from '@/logic/avatar';

const KEY = 'rezone.settings.v1';

export interface Settings {
  displayName: string;
  avatar: Avatar;
  group: GroupInfo | null;
  /** 伏せたときの z の符号（+1 / -1） */
  zSign: 1 | -1;
  /** ホーム画面を開いたまま伏せたら、自動でフォーカスを始める */
  autoStartOnFaceDown: boolean;
  /** 中断が長引いたときの罰（複数選べる） */
  penalties: Record<PenaltyKind, boolean>;
}

const defaults: Settings = {
  displayName: '',
  avatar: { kind: 'preset', value: 'leaf' },
  group: null,
  zSign: CONFIG.faceDown.defaultZSign as 1 | -1,
  autoStartOnFaceDown: true,
  penalties: { shockVisual: true, vibration: true, sound: false },
};

export class SettingsStore {
  private value: Settings = defaults;
  private listeners = new Set<() => void>();

  async load() {
    try {
      const raw = await AsyncStorage.getItem(KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Partial<Settings>;
        // 後から増えた項目（penalties の中身など）は既定値で補う
        this.value = { ...defaults, ...saved, avatar: validAvatar(saved.avatar), penalties: { ...defaults.penalties, ...saved.penalties } };
      }
    } catch (e) {
      console.warn('[Settings] load failed', e);
    }
    this.emit();
  }

  get(): Settings {
    return this.value;
  }

  async update(patch: Partial<Settings>) {
    this.value = { ...this.value, ...patch };
    this.emit();
    try {
      await AsyncStorage.setItem(KEY, JSON.stringify(this.value));
    } catch (e) {
      console.warn('[Settings] save failed', e);
    }
  }

  subscribe(l: () => void) {
    this.listeners.add(l);
    return () => {
      this.listeners.delete(l);
    };
  }

  private emit() {
    this.listeners.forEach((l) => l());
  }
}
