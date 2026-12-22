// 初回起動時（伏せの設定がまだ）に、伏せの設定画面（/calibrate）を開くフック。
// ルートの _layout から 1 か所だけ呼ぶ。センサーが無い端末でも毎回しつこく出さないよう、起動ごとに 1 回まで。

import { router, usePathname, useRootNavigationState } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useSettings } from '@/services/ServicesProvider';

export function useCalibrationGate() {
  const [settings] = useSettings();
  const navReady = useRootNavigationState()?.key != null;
  const shown = useRef(false);
  const pathname = usePathname();

  useEffect(() => {
    // ナビゲーションの準備ができる前に遷移するとエラーになるので待つ
    if (!navReady || shown.current || settings.calibratedZ !== null) return;
    shown.current = true;
    if (pathname === '/calibrate') return;
    router.push('/calibrate');
  }, [navReady, settings.calibratedZ, pathname]);
}
