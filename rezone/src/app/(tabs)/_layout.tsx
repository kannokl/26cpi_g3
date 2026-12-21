import { Tabs } from 'expo-router';
import { Text, type ColorValue } from 'react-native';
import { colors } from '@/components/ui';

function icon(char: string) {
  return function TabIcon({ color }: { color: ColorValue }) { return <Text style={{ fontSize: 20, color }}>{char}</Text>; };
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.sub,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'ホーム', tabBarIcon: icon('◎') }} />
      <Tabs.Screen name="group" options={{ title: 'グループ', tabBarIcon: icon('☰') }} />
      <Tabs.Screen name="history" options={{ title: '履歴', tabBarIcon: icon('▤') }} />
      <Tabs.Screen name="settings" options={{ title: '設定', tabBarIcon: icon('⚙') }} />
    </Tabs>
  );
}
