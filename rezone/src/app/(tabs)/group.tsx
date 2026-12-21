// グループ画面：作成・参加と、今日のフォーカス時間のランキング。

import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Card, Label, Screen, Title, colors } from '@/components/ui';
import { useServices, useSettings } from '@/services/ServicesProvider';
import type { MemberStat } from '@/types';

export default function GroupScreen() {
  const { group } = useServices();
  const [settings, updateSettings] = useSettings();
  const [members, setMembers] = useState<MemberStat[]>([]);
  const [name, setName] = useState(settings.displayName);
  const [groupName, setGroupName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  const current = settings.group;

  useEffect(() => {
    if (!current) {
      setMembers([]);
      return;
    }
    return group.subscribeMembers(current.id, setMembers);
  }, [current, group]);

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
        <Label>招待コード（メンバーに伝えてください）</Label>
        <Text style={styles.code}>{current.id}</Text>
      </Card>

      <Card>
        <Label>今日のフォーカス時間ランキング</Label>
        {members.length === 0 && <Text style={styles.sub}>読み込み中…</Text>}
        {members.map((m, i) => (
          <View key={m.uid} style={[styles.memberRow, m.isMe && styles.me]}>
            <Text style={styles.rank}>{i + 1}</Text>
            <Text style={styles.memberName}>
              {m.displayName}
              {m.isMe ? '（自分）' : ''}
            </Text>
            <Text style={styles.minutes}>{m.todayFocusMinutes} 分</Text>
          </View>
        ))}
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
                await group.leaveGroup(current.id).catch(() => {});
                await updateSettings({ group: null });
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
  code: { fontSize: 32, fontWeight: '700', letterSpacing: 4, color: colors.text },
  memberRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 12 },
  me: { backgroundColor: '#EEF2FF', borderRadius: 8, paddingHorizontal: 8 },
  rank: { width: 24, fontSize: 18, fontWeight: '700', color: colors.primary },
  memberName: { flex: 1, fontSize: 16, color: colors.text },
  minutes: { fontSize: 16, fontWeight: '600', color: colors.text },
});
