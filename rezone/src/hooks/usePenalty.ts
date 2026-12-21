// 中断が長引いたときの罰のうち、振動と音を受け持つフック（画面演出は ShockEffect）。
// すべてスマホ本体での出力で、腕輪へのコマンドや通電は一切行わない。

import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { CONFIG } from '@/config';
import type { PenaltyKind } from '@/types';

const BUZZ = require('../../assets/sounds/penalty-buzz.wav');

export function usePenalty(active: boolean, penalties: Record<PenaltyKind, boolean>) {
  const player = useAudioPlayer(BUZZ);

  // マナーモード（消音スイッチ）中でも罰の音が鳴るようにする。他のアプリの音は止めない
  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' }).catch(() => {});
  }, []);

  // 振動：罰の間、一定間隔で繰り返す
  const vibrate = active && penalties.vibration;
  useEffect(() => {
    if (!vibrate) return;
    const buzz = () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    buzz();
    const id = setInterval(buzz, CONFIG.focus.penaltyVibrationIntervalMs);
    return () => clearInterval(id);
  }, [vibrate]);

  // 音：罰の間、ブザー音をくり返し鳴らす。終わったら必ず止める
  const sound = active && penalties.sound;
  useEffect(() => {
    if (!sound) return;
    try {
      player.loop = true;
      player.volume = CONFIG.focus.penaltySoundVolume;
      player.seekTo(0).catch(() => {});
      player.play();
    } catch (e) {
      console.warn('[Penalty] sound failed', e);
    }
    return () => {
      try {
        player.pause();
      } catch {
        // 画面を閉じるときにプレイヤーが先に解放されている場合がある
      }
    };
  }, [sound, player]);
}
