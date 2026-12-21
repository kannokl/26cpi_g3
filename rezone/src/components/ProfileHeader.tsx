import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { Avatar } from './Avatar';
import { useSettings } from '@/services/ServicesProvider';
export function ProfileHeader() {
  const [settings] = useSettings();
  return <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
    <Text style={{ color: '#5B6573', fontWeight: '600' }}>Re: Focus</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="アイコンの設定を開く" onPress={() => router.navigate('/(tabs)/settings')}>
      <Avatar avatar={settings.avatar} size={36} />
    </Pressable>
  </View>;
}
