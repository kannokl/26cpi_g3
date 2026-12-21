// グループ画面：作成・参加と、今日のフォーカス時間のランキング。

import { useEffect, useState } from 'react';
import { Alert, AppState, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Avatar } from '@/components/Avatar';
import { shiftWeek, weekKey, weekLabel } from '@/logic/week';
import { Button, Card, Label, Screen, Title, colors } from '@/components/ui';
import { useServices, useSettings } from '@/services/ServicesProvider';
import type { MemberStat } from '@/types';

export default function GroupScreen() {
  const { group } = useServices();
  const [settings, updateSettings] = useSettings();
  const [snapshot, setSnapshot] = useState<{ key: string; members: MemberStat[]; error: string }>({ key: '', members: [], error: '' });
  const [name, setName] = useState(settings.displayName);
  const [groupName, setGroupName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [metric, setMetric] = useState<'points' | 'time'>('points');
  const [currentWeek, setCurrentWeek] = useState(() => weekKey());
  const [weekOffset, setWeekOffset] = useState(0);
  const selectedWeek = shiftWeek(currentWeek, weekOffset);
  useEffect(() => {
    const refresh = () => setCurrentWeek(weekKey());
    const id = setInterval(refresh, 30000);
    const sub = AppState.addEventListener('change', refresh);
    return () => { clearInterval(id); sub.remove(); };
  }, []);

  const current = settings.group;
  const subscriptionKey = `${current?.id ?? ''}/${selectedWeek}`;
  const loaded = snapshot.key === subscriptionKey;
  const members = loaded ? snapshot.members : [];
  const error = loaded ? snapshot.error : '';

  useEffect(() => {
    if (!current) return;
    return group.subscribeMembers(current.id,
      members => setSnapshot({ key: subscriptionKey, members, error: '' }), selectedWeek,
      e => setSnapshot({ key: subscriptionKey, members: [], error: e.message }));
  }, [current, group, selectedWeek, subscriptionKey]);

  const value = (m: MemberStat) => metric === 'points' ? m.weeklyPoints + m.bonusPoints : m.weeklyFocusSeconds;
  const ranked = [...members].sort((a, b) => value(b) - value(a) || a.uid.localeCompare(b.uid));

  const run = async (fn: () => Promise<void>) => {
    if (!name.trim()) {
      Alert.alert('表示名を入力してください');
      return;
    }
    setBusy(true);
    try {
      await updateSettings({ displayName: name.trim() });
      await fn();
    } catch (e) {
      Alert.alert('エラー', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (!current) {
    return (
      <Screen>
        <Title>グループ</Title>
        <Text style={styles.sub}>
          接続先：{group.kind === 'firebase' ? 'Firebase' : 'モック（この端末内だけ）'}
        </Text>

        <Card>
          <Label>表示名（ニックネーム）</Label>
          <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="例：かい" />
        </Card>

        <Card>
          <Label>新しいグループを作る</Label>
          <TextInput style={styles.input} value={groupName} onChangeText={setGroupName} placeholder="グループ名" />
          <Button
            title="作成"
            disabled={busy || !groupName.trim()}
            onPress={() =>
              run(async () => {
                const g = await group.createGroup(groupName.trim(), name.trim());
                await updateSettings({ group: g });
              })
            }
          />
        </Card>

        <Card>
          <Label>招待コードで参加する</Label>
          <TextInput
            style={styles.input}
            value={code}
            onChangeText={setCode}
            placeholder="6 文字のコード"
            autoCapitalize="characters"
          />
          <Button
            title="参加"
            variant="outline"
            disabled={busy || code.trim().length < 4}
            onPress={() =>
              run(async () => {
                const g = await group.joinGroup(code, name.trim());
                await updateSettings({ group: g });
              })
            }
          />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <Title>{current.name}</Title>
      <Card>
        <Text style={{ fontSize: 22, fontWeight: '700', color: colors.text }}>週間ランキング</Text>
        <Text style={styles.sub}>{weekLabel(selectedWeek)}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Pressable accessibilityRole="button" accessibilityLabel="前の週" onPress={() => setWeekOffset(v => v - 1)} style={{ padding: 10 }}><Text style={{ color: colors.primary }}>‹ 前の週</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => setWeekOffset(0)} style={{ padding: 10 }}><Text style={{ color: colors.primary }}>今週</Text></Pressable>
          <Pressable accessibilityRole="button" disabled={weekOffset === 0} accessibilityState={{ disabled: weekOffset === 0 }} onPress={() => setWeekOffset(v => v + 1)} style={{ padding: 10, opacity: weekOffset === 0 ? 0.3 : 1 }}><Text style={{ color: colors.primary }}>次の週 ›</Text></Pressable>
        </View>
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: '#EDF0F7', borderRadius: 14, padding: 4, gap: 4 }}>
          {(['points', 'time'] as const).map(tab => <Pressable key={tab} accessibilityRole="tab" accessibilityState={{ selected: metric === tab }}
            onPress={() => setMetric(tab)} style={{ flex: 1, borderRadius: 10, paddingVertical: 12, alignItems: 'center', backgroundColor: metric === tab ? colors.primary : 'transparent' }}>
            <Text style={{ color: metric === tab ? '#fff' : colors.sub, fontWeight: '700' }}>{tab === 'points' ? 'ポイント' : '作業時間'}</Text>
          </Pressable>)}
        </View>
        {group.kind === 'mock' && <Text style={styles.sub}>モック：この端末内のみ・ダミーメンバーを含みます</Text>}
        {!!error && <Text accessibilityRole="alert" style={{ color: colors.danger }}>読み込めませんでした：{error}</Text>}
        {!loaded && <Text style={styles.sub}>読み込み中…</Text>}
        {loaded && !error && ranked.length === 0 && <Text style={styles.sub}>この週の記録はありません。</Text>}
        {ranked.map((m) => (
          <View key={m.uid} style={[styles.memberRow, m.isMe && styles.me]}>
            <Text style={styles.rank}>{ranked.findIndex(other => value(other) === value(m)) + 1}</Text>
            <Avatar avatar={m.avatar} emergencies={m.weeklyEmergencyStops} />
            <Text style={styles.memberName}>
              {m.displayName}
              {m.isMe ? '（自分）' : ''}
            </Text>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.minutes}>{metric === 'points' ? `${m.weeklyPoints + m.bonusPoints} pt` : `${Math.floor(m.weeklyFocusSeconds / 60)} 分`}</Text>
              {metric === 'points' && m.bonusPoints > 0 && <Text style={{ fontSize: 11, color: colors.ok }}>1位 +{m.bonusPoints}pt 込み</Text>}
            </View>
          </View>
        ))}
      </Card>
      <Text style={styles.sub}>集中1分 +1pt・累計中断1分 −2pt。緊急停止した回は0pt。赤いバッジはその週の緊急停止回数です。</Text>
      <Text style={styles.sub}>週終了後、ポイント1位に100ptを加算します。同点1位は全員対象です。2位以下の増減はありません。</Text>
      <Card>
        <Label>招待コード</Label>
        <Text selectable style={styles.code}>{current.id}</Text>
      </Card>

      <Button
        title="グループを抜ける"
        variant="danger"
        onPress={() =>
          Alert.alert('グループを抜けますか？', '', [
            { text: 'キャンセル', style: 'cancel' },
            {
              text: '抜ける',
              style: 'destructive',
              onPress: async () => {
                try { await group.leaveGroup(current.id); await updateSettings({ group: null }); }
                catch { Alert.alert('グループを抜けられませんでした', '通信状態を確認して再度お試しください。'); }
              },
            },
          ])
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  sub: { fontSize: 14, color: colors.sub },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: colors.text,
  },
  code: { fontSize: 20, fontWeight: '600', letterSpacing: 3, color: colors.sub },
  memberRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 12 },
  me: { backgroundColor: '#EEF2FF', borderRadius: 8, paddingHorizontal: 8 },
  rank: { minWidth: 20, fontSize: 22, fontWeight: '700', color: colors.primary },
  memberName: { flex: 1, fontSize: 15, color: colors.text, flexShrink: 1 },
  minutes: { fontSize: 22, fontWeight: '700', color: colors.text },
});
