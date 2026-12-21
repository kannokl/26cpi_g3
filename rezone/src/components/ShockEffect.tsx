// 「電撃が走っているような」画面エフェクト（見た目だけ。腕輪への出力や通電とは無関係）。
//
// 光過敏への配慮：
// - 全画面のフラッシュは 1 秒に 2 回まで（WCAG の「1 秒に 3 回以下」を下回る）、明るさも控えめにする
// - iOS の「視差効果を減らす（Reduce Motion）」がオンなら、点滅・揺れをやめて静止表示にする

import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, View, useWindowDimensions } from 'react-native';

interface Segment {
  left: number;
  top: number;
  length: number;
  angle: number; // rad
}

const BOLT_COUNT = 3;
const BOLT_REGEN_MS = 450;
const FLASH_PERIOD_MS = 500; // 2 回/秒
const FLASH_MAX_OPACITY = 0.22;

/** 上から下へ走るギザギザの稲妻を、線分の配列として作る */
function makeBolt(w: number, h: number): Segment[] {
  const steps = 9;
  let x = w * (0.15 + Math.random() * 0.7);
  let y = -10;
  const points: { x: number; y: number }[] = [{ x, y }];
  for (let i = 1; i <= steps; i++) {
    x = Math.min(w, Math.max(0, x + (Math.random() - 0.5) * w * 0.22));
    y = ((h + 20) * i) / steps - 10;
    points.push({ x, y });
  }
  const segs: Segment[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    segs.push({ left: (a.x + b.x) / 2 - length / 2, top: (a.y + b.y) / 2, length, angle: Math.atan2(dy, dx) });
  }
  return segs;
}

function makeBolts(w: number, h: number): Segment[][] {
  return Array.from({ length: BOLT_COUNT }, () => makeBolt(w, h));
}

function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => sub.remove();
  }, []);
  return reduce;
}

/**
 * children を包み、active の間だけ電撃エフェクトを重ねる（揺れは children にかかる）。
 * エフェクトはタッチを妨げない（下のボタンはそのまま押せる）。
 */
export function ShockEffect({ active, children }: { active: boolean; children: React.ReactNode }) {
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const animate = active && !reduceMotion;

  const [bolts, setBolts] = useState<Segment[][]>(() => makeBolts(width, height));
  const boltOpacity = useRef(new Animated.Value(0)).current;
  const flash = useRef(new Animated.Value(0)).current;
  const shake = useRef(new Animated.Value(0)).current;

  // 稲妻：一定間隔で形を作り直し、パッと光って薄れる
  useEffect(() => {
    if (!active) return;
    if (!animate) {
      setBolts(makeBolts(width, height));
      boltOpacity.setValue(0.6);
      return;
    }
    const strike = () => {
      setBolts(makeBolts(width, height));
      Animated.sequence([
        Animated.timing(boltOpacity, { toValue: 1, duration: 40, useNativeDriver: true }),
        Animated.timing(boltOpacity, { toValue: 0.15, duration: BOLT_REGEN_MS - 80, useNativeDriver: true }),
      ]).start();
    };
    strike();
    const id = setInterval(strike, BOLT_REGEN_MS);
    return () => {
      clearInterval(id);
      boltOpacity.setValue(0);
    };
  }, [active, animate, width, height, boltOpacity]);

  // 全画面の青白いフラッシュ（2 回/秒）と、画面の小刻みな揺れ
  useEffect(() => {
    if (!animate) {
      flash.setValue(active ? 0.12 : 0);
      shake.setValue(0);
      return;
    }
    const flashLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(flash, { toValue: FLASH_MAX_OPACITY, duration: 60, useNativeDriver: true }),
        Animated.timing(flash, { toValue: 0, duration: FLASH_PERIOD_MS - 60, useNativeDriver: true }),
      ]),
    );
    const shakeLoop = Animated.loop(
      Animated.sequence([
        ...[-6, 6, -4, 4, 0].map((v) => Animated.timing(shake, { toValue: v, duration: 50, useNativeDriver: true })),
        Animated.delay(250),
      ]),
    );
    flashLoop.start();
    shakeLoop.start();
    return () => {
      flashLoop.stop();
      shakeLoop.stop();
      flash.setValue(0);
      shake.setValue(0);
    };
  }, [active, animate, flash, shake]);

  return (
    <View style={{ flex: 1 }}>
      <Animated.View style={{ flex: 1, transform: [{ translateX: shake }] }}>{children}</Animated.View>
      {active && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Animated.View style={[StyleSheet.absoluteFill, styles.flash, { opacity: flash }]} />
          <View style={[StyleSheet.absoluteFill, styles.edgeGlow]} />
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: boltOpacity }]}>
            {bolts.map((segs, bi) =>
              segs.map((s, si) => (
                <React.Fragment key={`${bi}-${si}`}>
                  <View
                    style={[
                      styles.glow,
                      { left: s.left, top: s.top - 6, width: s.length, transform: [{ rotate: `${s.angle}rad` }] },
                    ]}
                  />
                  <View
                    style={[
                      styles.core,
                      { left: s.left, top: s.top - 1.5, width: s.length, transform: [{ rotate: `${s.angle}rad` }] },
                    ]}
                  />
                </React.Fragment>
              )),
            )}
          </Animated.View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flash: { backgroundColor: '#CFE4FF' },
  edgeGlow: { borderWidth: 6, borderColor: 'rgba(120, 180, 255, 0.55)' },
  glow: { position: 'absolute', height: 12, borderRadius: 6, backgroundColor: 'rgba(120, 180, 255, 0.35)' },
  core: { position: 'absolute', height: 3, borderRadius: 1.5, backgroundColor: '#F2F8FF' },
});
