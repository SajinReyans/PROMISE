/**
 * FlameCelebration — a small, floating pink flame for PROMISE.
 *
 * How it stays smooth: the flame shapes are generated once, as a series of
 * slightly different "poses". While playing, only opacity and transform change,
 * all on the native driver, so no SVG paths are rebuilt per frame.
 *
 * Requires: react-native-svg   (npx expo install react-native-svg)
 */
import React, { memo, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  LayoutChangeEvent,
  Platform,
  StyleProp,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import Svg, { Defs, Ellipse, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import { colors as themeColors, fonts, space, type } from '../../theme';

export const PROMISE_FLAME = {
  rose: themeColors.rose,
  magenta: themeColors.magenta,
  aura: themeColors.aura,
  plum: themeColors.plum,
} as const;

export type FlamePalette = Record<keyof typeof PROMISE_FLAME, string>;

export interface FlameCelebrationProps {
  /** Plays once each time this changes to a new non-null value. */
  playKey: string | number | null;
  /** Completed habit title displayed beneath the flame. */
  habitName?: string | null;
  /** Consecutive-day streak count for the completed habit. */
  streak?: number | null;
  /** Short motivational message displayed beneath the flame. */
  message?: string | null;
  /** App-level reduced-motion preference combined with system reduced motion. */
  reducedMotion?: boolean;
  /** Total length in ms, clamped to 1000–2000. */
  duration?: number;
  /** Fixed flame width in dp. Omit to adapt to the container (120–180). */
  size?: number;
  colors?: FlamePalette;
  /** Number of small embers that drift off the edges. 0 disables them. */
  wisps?: number;
  onFinish?: () => void;
  style?: StyleProp<ViewStyle>;
}

/* ───────────────────────── geometry (pure) ───────────────────────── */

export const VIEW_W = 200;
export const VIEW_H = 260;
export const POSE_COUNT = 18;

/** Hand-shaped resting silhouettes. Each pose bends these like ribbons. */
const SHAPES = {
  body: 'M100 232C58 232 38 208 43 180C49 150 80 140 85 112C90 88 74 72 86 50C92 39 102 30 116 22C103 42 104 58 119 76C136 98 126 118 139 136C154 154 163 170 158 192C152 218 130 232 100 232Z',
  left: 'M70 224C42 208 36 180 52 158C64 142 68 128 56 104C82 116 96 140 87 164C80 186 86 208 108 231C94 234 80 231 70 224Z',
  right: 'M134 222C160 206 168 176 154 152C146 138 146 122 160 100C132 110 116 134 126 158C135 182 120 210 92 231C108 235 124 231 134 222Z',
  ribbon: 'M96 231C64 228 52 200 66 176C80 153 108 146 109 119C110 99 96 86 104 62C112 88 136 100 133 126C130 152 96 162 95 188C94 208 112 218 138 210C128 226 114 232 96 231Z',
  core: 'M102 229C78 224 72 202 86 184C100 167 123 158 118 128C138 148 134 170 118 185C103 199 101 214 121 224C115 228 109 230 102 229Z',
  curl: 'M112 30C97 22 101 7 119 0C111 9 124 17 112 30Z',
};

/**
 * Bends a path: the base stays planted while a travelling wave grows toward
 * the tips. Paths here use only absolute M, C and Z, so numbers are x,y pairs.
 */
export function warpPath(d: string, time: number, phase: number): string {
  return d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, a: string, b: string) => {
    const x = Number(a);
    const y = Number(b);
    const h = Math.min(1.1, Math.max(0, (232 - y) / 214));
    const wx = x + 12 * Math.pow(h, 1.3) * Math.sin(h * 6.5 - time * 1.6 + phase);
    const wy = y + 6 * h * Math.sin(time * 2 + h * 3 + phase);
    return `${Math.round(wx * 10) / 10} ${Math.round(wy * 10) / 10}`;
  });
}

export function posePaths(index: number) {
  const time = (index / POSE_COUNT) * Math.PI * 3;
  return {
    body: warpPath(SHAPES.body, time, 0),
    left: warpPath(SHAPES.left, time, 1.7),
    right: warpPath(SHAPES.right, time, 3.6),
    ribbon: warpPath(SHAPES.ribbon, time, 0.9),
    core: warpPath(SHAPES.core, time, 1.4),
    curl: warpPath(SHAPES.curl, time, 0.4),
  };
}

/* ───────────────────────── static art ───────────────────────── */

const FlamePose = memo(function FlamePose({
  index, width, height, colors, uid,
}: { uid: string; index: number; width: number; height: number; colors: FlamePalette }) {
  const p = useMemo(() => posePaths(index), [index]);
  const id = (name: string) => `${uid}-${name}-${index}`;

  // [name, bottom colour, top colour, bottom opacity, top opacity]
  const gradients = [
    ['body', colors.rose, colors.magenta, 0.96, 0.7],
    ['side', colors.magenta, colors.rose, 0.9, 0.55],
    ['ribbon', colors.aura, colors.rose, 0.98, 0.85],
    ['core', colors.aura, colors.aura, 1, 0.35],
  ] as const;
  const fill = (name: string) => `url(#${id(name)})`;

  return (
    <Svg width={width} height={height} viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}>
      <Defs>
        {gradients.map(([name, from, to, o1, o2]) => (
          <LinearGradient key={name} id={id(name)} x1="0.3" y1="1" x2="0.7" y2="0">
            <Stop offset="0" stopColor={from} stopOpacity={o1} />
            <Stop offset="1" stopColor={to} stopOpacity={o2} />
          </LinearGradient>
        ))}
      </Defs>
      {/* Neon halo: stacked soft strokes, so no blur filter is needed. */}
      {[18, 11, 5].map((w) => (
        <Path key={w} d={p.body} fill="none" stroke={colors.rose} strokeWidth={w}
          strokeOpacity={0.09} strokeLinejoin="round" />
      ))}
      <Path d={p.left} fill={fill('side')} />
      <Path d={p.right} fill={fill('side')} />
      <Path d={p.body} fill={fill('body')} />
      <Path d={p.body} fill="none" stroke={colors.aura} strokeWidth={1.2} strokeOpacity={0.55} />
      <Path d={p.ribbon} fill={fill('ribbon')} />
      <Path d={p.core} fill={fill('core')} />
      <Path d={p.core} fill="none" stroke={colors.aura} strokeWidth={3} strokeOpacity={0.35} />
      <Path d={p.curl} fill={fill('ribbon')} />
    </Svg>
  );
});

const Aura = memo(function Aura({
  width, height, colors, uid,
}: { uid: string; width: number; height: number; colors: FlamePalette }) {
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}>
      <Defs>
        <RadialGradient id={`${uid}-aura`} cx="50%" cy="50%" rx="50%" ry="50%">
          <Stop offset="0" stopColor={colors.aura} stopOpacity={0.3} />
          <Stop offset="0.55" stopColor={colors.rose} stopOpacity={0.14} />
          <Stop offset="1" stopColor={colors.rose} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Ellipse cx={100} cy={152} rx={98} ry={106} fill={`url(#${uid}-aura)`} />
    </Svg>
  );
});

/* ───────────────────────── animation ───────────────────────── */

/** Small seeded random so the wisps look the same on every run. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function makeWisps(count: number) {
  const rand = seeded(7);
  return Array.from({ length: count }, (_, i) => {
    const side = i % 2 === 0 ? -1 : 1;
    const start = 0.12 + rand() * 0.4;
    return {
      start,
      end: Math.min(0.96, start + 0.32 + rand() * 0.14),
      x0: side * (0.08 + rand() * 0.12), // fractions of flame width
      x1: side * (0.3 + rand() * 0.18),
      y0: 0.02 - rand() * 0.22,
      rise: 0.22 + rand() * 0.2,
      size: 0.04 + rand() * 0.045,
      tilt: side * (15 + rand() * 30),
    };
  });
}

/** Cross-fade window for one pose: fade in, brief hold, fade out. */
export function poseWindow(i: number) {
  const step = 1 / (POSE_COUNT - 1);
  const at = i * step;
  if (i === 0) return { input: [0, step * 0.35, step], output: [1, 1, 0] };
  if (i === POSE_COUNT - 1) return { input: [at - step, at], output: [0, 1] };
  return { input: [at - step, at, at + step * 0.35, at + step], output: [0, 1, 1, 0] };
}

export const ENVELOPE = {
  opacity: { input: [0, 0.12, 0.7, 1], output: [0, 1, 1, 0] },
  scale: { input: [0, 0.22, 0.38, 0.72, 1], output: [0.35, 1.07, 0.98, 1.02, 0.86] },
  lift: { input: [0, 0.3, 1], output: [0.09, 0, -0.13] }, // fraction of height
};

const range = (r: { input: number[]; output: number[] }, k = 1) => ({
  inputRange: r.input,
  outputRange: r.output.map((v) => v * k),
  extrapolate: 'clamp' as const,
});

/** null while the setting is still being read. */
function useReducedMotion(): boolean | null {
  const [reduced, setReduced] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => alive && setReduced(v))
      .catch(() => alive && setReduced(true)); // fail toward calm
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduced;
}

const NATIVE = Platform.OS !== 'web';

function FlameCelebration({
  playKey,
  habitName,
  streak,
  message,
  reducedMotion = false,
  duration = 1600,
  size,
  colors = PROMISE_FLAME,
  wisps = 7,
  onFinish,
  style,
}: FlameCelebrationProps) {
  // Unique gradient ids, so differently coloured instances never clash.
  const uid = `flame${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const screen = useWindowDimensions();
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [active, setActive] = useState(false);
  const systemReduced = useReducedMotion();
  const reduced = systemReduced === null ? null : systemReduced || reducedMotion;
  const progress = useRef(new Animated.Value(0)).current;
  const running = useRef<Animated.CompositeAnimation | null>(null);
  const lastKey = useRef<string | number | null>(null);
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;

  useEffect(() => {
    if (playKey === null) {
      lastKey.current = null;
      return;
    }
    if (reduced === null || playKey === lastKey.current) return;
    lastKey.current = playKey;
    if (running.current) return; // never stack or restart a flame

    progress.setValue(0);
    setActive(true);
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: Math.min(2000, Math.max(1000, duration)),
      easing: Easing.linear,
      useNativeDriver: NATIVE,
      isInteraction: false,
    });
    running.current = animation;
    animation.start(({ finished }) => {
      running.current = null;
      if (!finished) return;
      setActive(false);
      finishRef.current?.();
    });
  }, [playKey, reduced, duration, progress]);

  // Stop only on unmount, so a prop change cannot cut a flame short.
  useEffect(
    () => () => {
      running.current?.stop();
      running.current = null;
      lastKey.current = null;
    },
    [],
  );

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setBox({ width, height });
  };

  const room = box.width || screen.width;
  const tall = box.height || screen.height;
  const preferred = size ?? Math.min(180, Math.max(120, room * 0.42));
  // Very small containers win over the preferred minimum.
  const width = Math.round(Math.min(preferred, room, (tall * VIEW_W) / VIEW_H));
  const height = Math.round((width * VIEW_H) / VIEW_W);
  const particles = useMemo(() => makeWisps(wisps), [wisps]);
  const hasCaption = Boolean(habitName || message || (typeof streak === 'number' && streak > 0));

  return (
    <View
      pointerEvents="none"
      onLayout={onLayout}
      style={[styles.overlay, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {active && width > 0 && (
        <View style={styles.cluster}>
          <Animated.View
            style={{
              width,
              height,
              opacity: progress.interpolate(range(ENVELOPE.opacity)),
              transform: reduced
                ? []
                : [
                    { translateY: progress.interpolate(range(ENVELOPE.lift, height)) },
                    { scale: progress.interpolate(range(ENVELOPE.scale)) },
                  ],
            }}
          >
            <View style={StyleSheet.absoluteFill}>
              <Aura uid={uid} width={width} height={height} colors={colors} />
            </View>

            {reduced ? (
              // Reduced motion: one still flame that simply fades in and out.
              <View style={StyleSheet.absoluteFill}>
                <FlamePose uid={uid} index={2} width={width} height={height} colors={colors} />
              </View>
            ) : (
              <>
                {Array.from({ length: POSE_COUNT }, (_, i) => (
                  <Animated.View
                    key={i}
                    renderToHardwareTextureAndroid
                    shouldRasterizeIOS
                    style={[StyleSheet.absoluteFill, { opacity: progress.interpolate(range(poseWindow(i))) }]}
                  >
                    <FlamePose uid={uid} index={i} width={width} height={height} colors={colors} />
                  </Animated.View>
                ))}

                {particles.map((w, i) => {
                  const s = w.size * width;
                  const input = [w.start, w.end];
                  const move = (from: number, to: number) =>
                    progress.interpolate({ inputRange: input, outputRange: [from, to], extrapolate: 'clamp' });
                  return (
                    <Animated.View
                      key={`w${i}`}
                      style={{
                        position: 'absolute',
                        left: width / 2 - s / 2,
                        top: height / 2 - s,
                        opacity: progress.interpolate({
                          inputRange: [w.start, w.start + 0.08, w.end],
                          outputRange: [0, 0.8, 0],
                          extrapolate: 'clamp',
                        }),
                        transform: [
                          { translateX: move(w.x0 * width, w.x1 * width) },
                          { translateY: move(w.y0 * height, (w.y0 - w.rise) * height) },
                          { rotate: progress.interpolate({ inputRange: input, outputRange: ['0deg', `${w.tilt}deg`], extrapolate: 'clamp' }) },
                          { scale: move(1, 0.35) },
                        ],
                      }}
                    >
                      <Svg width={s} height={s * 2} viewBox="0 0 20 40">
                        <Path d="M13 2C12 13 18 21 16 29C14 37 6 38 4 31C2 22 11 15 13 2Z" fill={i % 3 === 0 ? colors.aura : colors.rose} />
                      </Svg>
                    </Animated.View>
                  );
                })}
              </>
            )}
          </Animated.View>

          {hasCaption ? (
            <Animated.View
              style={[
                styles.captionWrap,
                {
                  maxWidth: Math.min(320, Math.max(200, room - space.xxxl)),
                  opacity: progress.interpolate(range(ENVELOPE.opacity)),
                  transform: reduced
                    ? []
                    : [{ translateY: progress.interpolate({ inputRange: [0, 0.25, 1], outputRange: [8, 0, -6], extrapolate: 'clamp' }) }],
                },
              ]}
            >
              {habitName ? (
                <Text style={styles.habitText} numberOfLines={1}>
                  {habitName}
                </Text>
              ) : null}
              {message ? (
                <Text style={styles.messageText} numberOfLines={2}>
                  {message}
                </Text>
              ) : null}
            </Animated.View>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
    overflow: 'visible',
    zIndex: 10,
  },
  cluster: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  captionWrap: {
    alignItems: 'center',
    marginTop: space.xs,
    gap: 2,
    backgroundColor: 'transparent',
  },
  habitText: {
    fontFamily: fonts.display,
    fontVariant: ['tabular-nums'],
    ...type.caption,
    color: themeColors.aura,
    textAlign: 'center',
    textShadowColor: themeColors.void,
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 8,
  },
  messageText: {
    fontFamily: fonts.display,
    fontVariant: ['tabular-nums'],
    ...type.bodyLg,
    color: themeColors.silver,
    textAlign: 'center',
    textShadowColor: themeColors.void,
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 10,
  },
});

export default memo(FlameCelebration);
