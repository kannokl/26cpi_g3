// 腕輪のモック。BLE は Expo Go では使えないため、送ったコマンドをログに出すだけ。
// 本物の腕輪とつなぐときは BLE 版を作り、ServicesProvider で差し替える（開発用ビルドが必要）。

import type { BraceletCommand, BraceletState } from '@/types';
import type { BraceletService } from '../interfaces';

export class MockBraceletService implements BraceletService {
  readonly kind = 'mock' as const;
  private state: BraceletState = { kind: 'connected', isWorn: true };
  private listeners = new Set<(s: BraceletState) => void>();
  /** 画面で確認できるよう、直近のコマンドを残す */
  readonly history: { at: number; cmd: BraceletCommand }[] = [];

  getState() {
    return this.state;
  }

  subscribe(onChange: (s: BraceletState) => void) {
    this.listeners.add(onChange);
    return () => {
      this.listeners.delete(onChange);
    };
  }

  send(cmd: BraceletCommand) {
    this.history.unshift({ at: Date.now(), cmd });
    this.history.splice(20);
    console.log(`[MockBracelet] ${cmd}（模擬出力・非通電）`);
  }

  /** 設定画面から切断・装着状態を試すためのデバッグ用 */
  setStateForDebug(s: BraceletState) {
    this.state = s;
    this.listeners.forEach((l) => l(s));
  }
}
