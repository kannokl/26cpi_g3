// ユーザー設定（表示名、所属グループ、伏せの設定、罰の選択）を端末に保存する。

import AsyncStorage from '@react-native-async-storage/async-storage';
import { CONFIG } from '@/config';
import type { Avatar, GroupInfo, PenaltyKind } from '@/types';
import { validAvatar } from '@/logic/avatar';

const KEY = 'rezone.settings.v1';

export interface Settings {
  displayName: string;
  avatar: Avatar;
  group: GroupInfo | null;
  /** 伏せたときの z の符号（+1 / -1）。伏せの設定（calibrate 画面）で calibratedZ から決める */
  zSign: 1 | -1;
  /** 伏せの設定で測った、伏せたときの z（生の値）。null は未設定（初回起動時に設定画面を出す） */
  calibratedZ: number | null;
  /** ホーム画面を開いたまま伏せたら、自動でフォーカスを始める */
  autoStartOnFaceDown: boolean;
  /** 中断が長引いたときの罰（複数選べる）。shockVisual（画面演出）は設定に関係なく常に出す */
  penalties: Record<PenaltyKind, boolean>;
}

const defaults: Settings = {
  displayName: '',
  avatar: { kind: 'preset', value: 'leaf' },
  group: null,
  zSign: CONFIG.faceDown.defaultZSign as 1 | -1,
  calibratedZ: null,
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
        const calibratedZ = typeof saved.calibratedZ === 'number' && Number.isFinite(saved.calibratedZ)
          && Math.abs(saved.calibratedZ) >= CONFIG.calibration.minAbsZ ? saved.calibratedZ : null;
        this.value = { ...defaults, ...saved, calibratedZ, avatar: validAvatar(saved.avatar), penalties: { ...defaults.penalties, ...saved.penalties } };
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
