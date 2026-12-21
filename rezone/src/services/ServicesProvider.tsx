// 本物とモックを切り替える場所（依存性の注入）。
// 結合のときは、ここでモックを本物に一つずつ差し替える。

import React, { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, View } from 'react-native';
import type { BraceletService, GroupService } from './interfaces';
import { FirebaseGroupService } from './firebase/FirebaseGroupService';
import { isFirebaseConfigured } from './firebase/firebase';
import { LogStore } from './LogStore';
import { MockBraceletService } from './mock/MockBraceletService';
import { MockGroupService } from './mock/MockGroupService';
import { SettingsStore } from './SettingsStore';

export interface AppServices {
  group: GroupService;
  bracelet: BraceletService;
  logs: LogStore;
  settings: SettingsStore;
}

function createServices(): AppServices {
  return {
    // .env に Firebase のキーがあれば本物、なければモック
    group: isFirebaseConfigured ? new FirebaseGroupService() : new MockGroupService(),
    bracelet: new MockBraceletService(),
    logs: new LogStore(),
    settings: new SettingsStore(),
  };
}

const Ctx = createContext<AppServices | null>(null);

export function ServicesProvider({ children }: { children: React.ReactNode }) {
  const services = useMemo(createServices, []);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    Promise.all([services.logs.load(), services.settings.load()]).finally(() => setReady(true));
  }, [services]);

  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator />
      </View>
    );
  }
  return <Ctx.Provider value={services}>{children}</Ctx.Provider>;
}

export function useServices(): AppServices {
  const s = useContext(Ctx);
  if (!s) throw new Error('ServicesProvider の外で useServices が呼ばれました');
  return s;
}

/** 設定を購読して返す */
export function useSettings() {
  const { settings } = useServices();
  const value = useSyncExternalStore(
    (l) => settings.subscribe(l),
    () => settings.get(),
  );
  return [value, settings.update.bind(settings)] as const;
}

/** 記録の一覧を購読して返す */
export function useSessions() {
  const { logs } = useServices();
  return useSyncExternalStore(
    (l) => logs.subscribe(l),
    () => logs.list(),
  );
}
