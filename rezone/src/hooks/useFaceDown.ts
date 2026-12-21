// 加速度センサーを購読し、伏せ／表向きの「確定した変化」を通知するフック。

import { Accelerometer } from 'expo-sensors';
import { useEffect, useRef, useState } from 'react';
import { CONFIG } from '@/config';
import { FaceDownDetector, type Orientation } from '@/logic/faceDownDetector';

interface Options {
  enabled: boolean;
  zSign: 1 | -1;
  /**
   * 検知を始めるときの「確定済み」の向き。'faceDown' にすると、
   * 一度持ち上げて表向きになるまで FACE_DOWN を出さない（伏せたままの再開始を防ぐ）。
   */
  initial?: Orientation;
  onChange: (o: Orientation) => void;
}

export function useFaceDown({ enabled, zSign, initial = 'faceUp', onChange }: Options) {
  const [available, setAvailable] = useState<boolean | null>(null);
  const [orientation, setOrientation] = useState<Orientation>('faceUp');
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    if (!enabled) return;
    let sub: { remove(): void } | null = null;
    let cancelled = false;
    const detector = new FaceDownDetector(CONFIG.faceDown);
    detector.reset(initial);

    Accelerometer.isAvailableAsync().then((ok) => {
      if (cancelled) return;
      setAvailable(ok);
      if (!ok) return;
      Accelerometer.setUpdateInterval(CONFIG.faceDown.sampleMs);
      sub = Accelerometer.addListener(({ z }) => {
        const changed = detector.update(z * zSign, Date.now());
        if (changed) {
          setOrientation(changed);
          onChangeRef.current(changed);
        }
      });
    });

    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [enabled, zSign, initial]);

  return { available, orientation };
}

/** 設定画面でセンサーの生の値を確認するためのフック */
export function useAccelerometerValues(enabled: boolean) {
  const [v, setV] = useState({ x: 0, y: 0, z: 0 });
  useEffect(() => {
    if (!enabled) return;
    Accelerometer.setUpdateInterval(200);
    const sub = Accelerometer.addListener(({ x, y, z }) => setV({ x, y, z }));
    return () => sub.remove();
  }, [enabled]);
  return v;
}
