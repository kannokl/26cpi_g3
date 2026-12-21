// 記録更新・定期送信・アプリ復帰時に日次と週次の集計だけを共有する。

import { useEffect } from 'react';
import { AppState } from 'react-native';
import { summarizeWeek } from '@/logic/points';
import { shiftWeek, weekKey } from '@/logic/week';
import { CONFIG } from '@/config';
import { useServices, useSessions, useSettings } from '@/services/ServicesProvider';

export function useGroupReporter() {
  const { group, logs } = useServices();
  const [settings] = useSettings();
  const sessions = useSessions();
  const groupId = settings.group?.id;

  useEffect(() => {
    if (!groupId) return;
    let sending = false;
    let cancelled = false;
    const report = async () => {
      if (sending || cancelled) return;
      sending = true;
      const t = logs.today();
      const key = weekKey();
      try {
        // 前週の最終送信も試す。確定済みの週はサービス側で変更しない。
        for (const week of [shiftWeek(key, -1), key]) {
          if (cancelled) break;
          await group.reportToday(groupId, {
            displayName: settings.displayName || '名無し',
            avatar: settings.avatar,
            todayFocusMinutes: t.minutes,
            todaySessions: t.sessions,
            weekKey: week,
            ...summarizeWeek(logs.list(), week),
          });
        }
      } catch (e) { console.warn('[GroupReporter]', e); }
      finally { sending = false; }
    };
    report();
    const id = setInterval(report, CONFIG.group.reportIntervalMs);
    const sub = AppState.addEventListener('change', state => { if (state === 'active') report(); });
    return () => { cancelled = true; clearInterval(id); sub.remove(); };
  }, [groupId, sessions, settings.displayName, settings.avatar, group, logs]);
}
