import { Image, StyleSheet, Text, View } from 'react-native';
import type { Avatar as AvatarValue } from '@/types';
import { PRESET_AVATARS, validAvatar } from '@/logic/avatar';

export function Avatar({ avatar, size = 44, emergencies = 0 }: { avatar: AvatarValue; size?: number; emergencies?: number }) {
  const value = validAvatar(avatar);
  return (
    <View style={{ width: size, height: size }} accessibilityLabel={emergencies > 0 ? `アイコン、今週の緊急停止 ${emergencies} 回` : 'ユーザーアイコン'}>
      <View style={[styles.circle, { width: size, height: size, borderRadius: size / 2 }]}>
        {value.kind === 'photo' ? <Image source={{ uri: value.value }} style={{ width: size, height: size }} />
          : <Text style={{ fontSize: size * 0.55 }}>{PRESET_AVATARS.find(p => p.id === value.value)?.symbol ?? '🌿'}</Text>}
      </View>
      {emergencies > 0 && <View style={styles.badge}><Text style={styles.badgeText}>{emergencies > 99 ? '99+' : emergencies}</Text></View>}
    </View>
  );
}
const styles = StyleSheet.create({
  circle: { backgroundColor: '#EAF0FF', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  badge: { position: 'absolute', right: -6, top: -6, minWidth: 21, height: 21, borderRadius: 11, paddingHorizontal: 4, backgroundColor: '#D64545', borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontSize: 10, fontWeight: '700', color: '#fff' },
});
