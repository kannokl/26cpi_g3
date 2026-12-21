import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useGroupReporter } from '@/hooks/useGroupReporter';
import { ServicesProvider } from '@/services/ServicesProvider';

function Background() {
  // グループへの定期送信はアプリ全体で 1 か所だけ動かす
  useGroupReporter();
  return null;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ServicesProvider>
        <Background />
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
          {/* フォーカス画面は全画面で開き、スワイプで閉じられないようにする */}
          <Stack.Screen name="focus" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          {/* 日報の一覧（履歴タブから開く） */}
          <Stack.Screen name="reports" />
        </Stack>
      </ServicesProvider>
    </SafeAreaProvider>
  );
}
