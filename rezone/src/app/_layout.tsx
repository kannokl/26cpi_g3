import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useCalibrationGate } from '@/hooks/useCalibrationGate';
import { useGroupReporter } from '@/hooks/useGroupReporter';
import { ServicesProvider } from '@/services/ServicesProvider';

function Background() {
  // グループへの定期送信はアプリ全体で 1 か所だけ動かす
  useGroupReporter();
  // 伏せの設定がまだなら、最初に設定画面を開く
  useCalibrationGate();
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
          {/* 伏せの設定（初回起動時と、設定画面の「やり直す」から開く） */}
          <Stack.Screen name="calibrate" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
        </Stack>
      </ServicesProvider>
    </SafeAreaProvider>
  );
}
