// 設定画面：表示名、センサー確認（伏せ判定の向き）、腕輪モックのテスト、データ消去。

import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Card, Label, Screen, Title, colors } from '@/components/ui';
import { CONFIG } from '@/config';
import { useAccelerometerValues } from '@/hooks/useFaceDown';
import { MockBraceletService } from '@/services/mock/MockBraceletService';
import { useServices, useSettings } from '@/services/ServicesProvider';
import type { PenaltyKind } from '@/types';
import { Avatar } from '@/components/Avatar';
import { PRESET_AVATARS } from '@/logic/avatar';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

// 罰の選択肢。すべてスマホ本体での出力（非通電）
const PENALTY_OPTIONS: { kind: PenaltyKind; title: string; desc: string }[] = [
  { kind: 'shockVisual', title: '電撃の演出（画面）', desc: '稲妻と画面のフラッシュ・揺れを表示' },
  { kind: 'vibration', title: '振動', desc: 'スマホをくり返し振動させる' },
  { kind: 'sound', title: '音', desc: 'ブザー音を鳴らす（マナーモードでも鳴ります）' },
];

export default function SettingsScreen() {
  const { bracelet, logs, group } = useServices();
  const [settings, update] = useSettings();
  const [name, setName] = useState(settings.displayName);
  const [showSensor, setShowSensor] = useState(false);
  const [picking, setPicking] = useState(false);
  const pickAvatar = async () => {
    setPicking(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
      if (result.canceled) return;
      const context = ImageManipulator.manipulate(result.assets[0].uri);
      context.resize({ width: 128 });
      const rendered = await context.renderAsync();
      const image = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.65, base64: true });
      const value = `data:image/jpeg;base64,${image.base64 ?? ''}`;
      if (!image.base64 || value.length > 60000) throw new Error('画像を小さくできませんでした。別の画像を選んでください。');
      await update({ avatar: { kind: 'photo', value } });
    } catch (e) { Alert.alert('アイコンを変更できませんでした', e instanceof Error ? e.message : String(e)); }
    finally { setPicking(false); }
  };
  const v = useAccelerometerValues(showSensor);
  const zSigned = v.z * settings.zSign;
  const judged =
    zSigned > CONFIG.faceDown.downThreshold ? '伏せ' : zSigned < CONFIG.faceDown.upThreshold ? '表向き' : '中間';

  return (
    <Screen>
      <Title>設定</Title>
      <Card>
        <Label>プロフィールアイコン</Label>
        <Avatar avatar={settings.avatar} size={64} />
        <Text style={styles.sub}>選んだアイコンはグループのメンバーに表示されます。</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {PRESET_AVATARS.map(p => <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={p.label}
            accessibilityState={{ selected: settings.avatar.kind === 'preset' && settings.avatar.value === p.id }}
            style={{ padding: 4, borderRadius: 28, borderWidth: 2, borderColor: settings.avatar.kind === 'preset' && settings.avatar.value === p.id ? colors.primary : 'transparent' }}
            onPress={() => update({ avatar: { kind: 'preset', value: p.id } })}>
            <Avatar avatar={{ kind: 'preset', value: p.id }} />
          </Pressable>)}
        </View>
        <Button title={picking ? '読み込み中…' : '写真フォルダから選ぶ'} variant="outline" disabled={picking} onPress={pickAvatar} />
      </Card>

      <Card>
        <Label>表示名</Label>
        <TextInput style={styles.input} value={name} onChangeText={setName} />
        <Button title="保存" onPress={() => update({ displayName: name.trim() })} />
      </Card>

      <Card>
        <Label>伏せて自動スタート</Label>
        <Text style={styles.sub}>
          ホーム画面を開いたままスマホを伏せると、{CONFIG.focus.autoStartMinutes} 分のフォーカスを自動で始めます。
          アプリを閉じている間や画面ロック中は、iOS の制限で検知できません。
        </Text>
        <Text style={styles.sub}>現在：{settings.autoStartOnFaceDown ? 'オン' : 'オフ'}</Text>
        <Button
          title={settings.autoStartOnFaceDown ? 'オフにする' : 'オンにする'}
          variant="outline"
          onPress={() => update({ autoStartOnFaceDown: !settings.autoStartOnFaceDown })}
        />
      </Card>

      <Card>
        <Label>中断が長引いたときの罰</Label>
        <Text style={styles.sub}>
          中断が {CONFIG.focus.shockEffectAfterSec} 秒を超えると、選んだ罰が始まります（複数選択可）。もう一度伏せると止まります。
        </Text>
        {PENALTY_OPTIONS.map((o) => {
          const on = settings.penalties[o.kind];
          return (
            <Pressable
              key={o.kind}
              accessibilityRole="switch"
              accessibilityState={{ checked: on }}
              onPress={() => update({ penalties: { ...settings.penalties, [o.kind]: !on } })}
              style={styles.toggleRow}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.toggleTitle}>{o.title}</Text>
                <Text style={styles.sub}>{o.desc}</Text>
              </View>
              <View style={[styles.switchTrack, on && styles.switchTrackOn]}>
                <View style={[styles.switchThumb, on && styles.switchThumbOn]} />
              </View>
            </Pressable>
          );
        })}
      </Card>

      <Card>
        <Label>センサー確認（伏せ判定の向き）</Label>
        <Text style={styles.sub}>
          スマホを伏せたときに「伏せ」と出ればOK。逆になる場合は「向きを反転」を押してください。
        </Text>
        <Button
          title={showSensor ? 'センサー表示を止める' : 'センサーの値を表示'}
          variant="outline"
          onPress={() => setShowSensor((s) => !s)}
        />
        {showSensor && (
          <View style={{ gap: 4 }}>
            <Text style={styles.mono}>
              x {v.x.toFixed(2)}  y {v.y.toFixed(2)}  z {v.z.toFixed(2)}
            </Text>
            <Text style={styles.mono}>
              補正後 z {zSigned.toFixed(2)} → 判定：{judged}
            </Text>
          </View>
        )}
        <Text style={styles.sub}>現在の向き設定：{settings.zSign === 1 ? '+1' : '-1'}</Text>
        <Button title="向きを反転" variant="outline" onPress={() => update({ zSign: settings.zSign === 1 ? -1 : 1 })} />
      </Card>

      {bracelet instanceof MockBraceletService && (
        <Card>
          <Label>腕輪モックのテスト</Label>
          <Text style={styles.sub}>フォーカス中に「切断」を押すと、安全のため自動で終了するかを確認できます。</Text>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Button
                title="接続"
                variant="outline"
                onPress={() => bracelet.setStateForDebug({ kind: 'connected', isWorn: true })}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                title="切断"
                variant="danger"
                onPress={() => bracelet.setStateForDebug({ kind: 'disconnected' })}
              />
            </View>
          </View>
        </Card>
      )}

      <Card>
        <Label>接続先</Label>
        <Text style={styles.sub}>グループ：{group.kind === 'firebase' ? 'Firebase' : 'モック'}</Text>
        <Text style={styles.sub}>腕輪：{bracelet.kind === 'mock' ? 'モック（模擬出力・非通電）' : 'BLE'}</Text>
      </Card>

      <Button
        title="記録をすべて消去"
        variant="danger"
        onPress={() =>
          Alert.alert('記録をすべて消去しますか？', '元に戻せません。', [
            { text: 'キャンセル', style: 'cancel' },
            { text: '消去', style: 'destructive', onPress: () => logs.clear() },
          ])
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: colors.text,
  },
  sub: { fontSize: 14, color: colors.sub },
  mono: { fontFamily: 'Courier', fontSize: 14, color: colors.text },
  row: { flexDirection: 'row', gap: 10 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingVertical: 6 },
  toggleTitle: { fontSize: 16, color: colors.text },
  switchTrack: { width: 50, height: 30, borderRadius: 15, backgroundColor: colors.border, padding: 3 },
  switchTrackOn: { backgroundColor: colors.primary },
  switchThumb: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#fff' },
  switchThumbOn: { transform: [{ translateX: 20 }] },
});
