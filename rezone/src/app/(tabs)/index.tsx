// ホーム画面：今日のフォーカス時間と、フォーカスの開始。

import { router, useIsFocused } from 'expo-router';
import { useSyncExternalStore } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Card, Label, Screen, Title, colors } from '@/components/ui';
import { CONFIG } from '@/config';
import { useFaceDown } from '@/hooks/useFaceDown';
import { useServices, useSessions, useSettings } from '@/services/ServicesProvider';

export default function HomeScreen() {
  const { logs, bracelet } = useServices();
  const [settings] = useSettings();
  useSessions(); // 記録が増えたら再描画
  const today = logs.today();
  // ホーム画面を開いたまま伏せたら自動でフォーカスを始める。
  // iOS ではアプリを開いていない間はセンサーを読めないため、「アプリを開いて伏せる」が条件。
  // initial='faceDown' で、一度表向きを確認してからでないと開始しない（終了直後に伏せたまま再開始しない）。
  const isFocused = useIsFocused();
  useFaceDown({
    enabled: isFocused && settings.autoStartOnFaceDown,
    zSign: settings.zSign,
    initial: 'faceDown',
    onChange: (o) => {
      if (o === 'faceDown') {
        router.push({ pathname: '/focus', params: { minutes: String(CONFIG.focus.autoStartMinutes) } });
      }
    },
  });

  const braceletState = useSyncExternalStore(
    (l) => bracelet.subscribe(l),
    () => bracelet.getState(),
  );

  const braceletText =
    braceletState.kind === 'connected'
      ? braceletState.isWorn
        ? '接続中・装着中'
        : '接続中・未装着'
      : braceletState.kind === 'connecting'
        ? '接続しています…'
        : '未接続';

  return (
    <Screen>
      <Title>Re: Zone</Title>

      <Card>
        <Label>今日フォーカスした時間</Label>
        <Text style={styles.big}>
          {today.minutes}
          <Text style={styles.unit}> 分</Text>
        </Text>
        <View style={styles.row}>
          <Text style={styles.small}>回数 {today.sessions}</Text>
          <Text style={styles.small}>中断 {today.interruptions}</Text>
        </View>
      </Card>

      <Card>
        <Label>フォーカスを始める</Label>
        <Text style={styles.small}>開始後、スマホを画面を下にして置くと計測が始まります。</Text>
        {settings.autoStartOnFaceDown && (
          <Text style={styles.small}>
            この画面を開いたまま伏せても、{CONFIG.focus.autoStartMinutes} 分のフォーカスが自動で始まります。
          </Text>
        )}
        <View style={{ gap: 10, marginTop: 4 }}>
          {CONFIG.focus.presets.map((m) => (
            <Button
              key={m}
              title={m === 1 ? '1 分（動作確認用）' : `${m} 分`}
              variant={m === 1 ? 'outline' : 'primary'}
              onPress={() => router.push({ pathname: '/focus', params: { minutes: String(m) } })}
            />
          ))}
        </View>
      </Card>

      <Card>
        <Label>腕輪（{bracelet.kind === 'mock' ? 'モック' : 'BLE'}）</Label>
        <Text style={styles.small}>{braceletText}</Text>
      </Card>

      <Card>
        <Label>グループ</Label>
        <Text style={styles.small}>
          {settings.group ? `${settings.group.name}（コード ${settings.group.id}）` : '未参加'}
        </Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  big: { fontSize: 48, fontWeight: '700', color: colors.text },
  unit: { fontSize: 18, fontWeight: '500', color: colors.sub },
  row: { flexDirection: 'row', gap: 16 },
  small: { fontSize: 14, color: colors.sub },
});
