// 日報の一覧：途中終了（manual）のときに書いた日報だけを新しい順に並べる。履歴タブから開く。

import { router } from 'expo-router';
import { StyleSheet, Text } from 'react-native';
import { Button, Card, Label, Screen, Title, colors } from '@/components/ui';
import { formatClock, formatDateTime } from '@/logic/date';
import { useSessions } from '@/services/ServicesProvider';

export default function ReportsScreen() {
  const sessions = useSessions();
  const withReport = sessions.filter((s) => s.report).sort((a, b) => b.startedAt - a.startedAt);

  return (
    <Screen>
      <Button title="‹ 履歴に戻る" variant="outline" onPress={() => router.back()} />
      <Title>日報の一覧</Title>
      {withReport.length === 0 && <Text style={styles.sub}>まだ日報がありません。</Text>}
      {withReport.map((s) => (
        <Card key={s.id}>
          <Label>
            {formatDateTime(s.startedAt)} ・ {formatClock(s.focusedSeconds)}／予定 {s.plannedMinutes} 分
          </Label>
          <Text style={styles.reportLabel}>今回やったこと</Text>
          <Text style={styles.reportText}>{s.report!.done}</Text>
          <Text style={styles.reportLabel}>次回やること</Text>
          <Text style={styles.reportText}>{s.report!.next}</Text>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  sub: { fontSize: 14, color: colors.sub },
  reportLabel: { fontSize: 12, color: colors.sub },
  reportText: { fontSize: 14, color: colors.text, marginBottom: 4 },
});
