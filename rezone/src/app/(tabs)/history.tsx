// 履歴画面：フォーカスの記録一覧と CSV 書き出し（検証の集計用）。日報だけの一覧（/reports）へも移れる。

import { router } from 'expo-router';
import { Share, StyleSheet, Text, View } from 'react-native';
import { Button, Card, Label, Screen, Title, colors } from '@/components/ui';
import { formatClock, formatDateTime } from '@/logic/date';
import { useServices, useSessions } from '@/services/ServicesProvider';
import type { EndReason } from '@/types';

const REASON: Record<EndReason, string> = {
  completed: '達成',
  manual: '途中終了',
  emergency: '緊急',
  braceletLost: '切断',
};

export default function HistoryScreen() {
  const { logs } = useServices();
  const sessions = useSessions();
  const hasReports = sessions.some((s) => s.report);

  return (
    <Screen>
      <Title>履歴</Title>
      <Button
        title="日報の一覧を見る"
        variant="outline"
        disabled={!hasReports}
        onPress={() => router.push('/reports')}
      />
      <Button
        title="CSV を共有する"
        variant="outline"
        disabled={sessions.length === 0}
        onPress={() => Share.share({ message: logs.toCsv() })}
      />
      {sessions.length === 0 && <Text style={styles.sub}>まだ記録がありません。</Text>}
      {sessions.map((s) => (
        <Card key={s.id}>
          <View style={styles.row}>
            <Label>{formatDateTime(s.startedAt)}</Label>
            <Text style={[styles.badge, s.endReason === 'completed' && { color: colors.ok }]}>
              {REASON[s.endReason]}
            </Text>
          </View>
          <Text style={styles.main}>
            {formatClock(s.focusedSeconds)} <Text style={styles.sub}>／ 予定 {s.plannedMinutes} 分</Text>
          </Text>
          <Text style={styles.sub}>中断 {s.interruptions} 回</Text>
          {s.report && (
            <View style={styles.report}>
              <Text style={styles.reportLabel}>今回やったこと</Text>
              <Text style={styles.reportText}>{s.report.done}</Text>
              <Text style={styles.reportLabel}>次回やること</Text>
              <Text style={styles.reportText}>{s.report.next}</Text>
            </View>
          )}
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  badge: { fontSize: 13, fontWeight: '600', color: colors.sub },
  main: { fontSize: 22, fontWeight: '600', color: colors.text },
  sub: { fontSize: 14, color: colors.sub, fontWeight: '400' },
  report: { marginTop: 4, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, gap: 2 },
  reportLabel: { fontSize: 12, color: colors.sub },
  reportText: { fontSize: 14, color: colors.text, marginBottom: 4 },
});
