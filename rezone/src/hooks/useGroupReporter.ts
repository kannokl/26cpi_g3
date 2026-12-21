// 記録が増えたときと一定間隔で、自分の今日の値をグループに送る。

import { useEffect } from 'react';
import { CONFIG } from '@/config';
import { useServices, useSessions, useSettings } from '@/services/ServicesProvider';

export function useGroupReporter() {
  const { group, logs } = useServices();
  const [settings] = useSettings();
  const sessions = useSessions();
  const groupId = settings.group?.id;

  useEffect(() => {
    if (!groupId) return;
    const report = () => {
      const t = logs.today();
      group
        .reportToday(groupId, {
          displayName: settings.displayName || '名無し',
          todayFocusMinutes: t.minutes,
          todaySessions: t.sessions,
        })
        .catch((e) => console.warn('[GroupReporter]', e));
    };
    report();
    const id = setInterval(report, CONFIG.group.reportIntervalMs);
    return () => clearInterval(id);
  }, [groupId, sessions, settings.displayName, group, logs]);
}
