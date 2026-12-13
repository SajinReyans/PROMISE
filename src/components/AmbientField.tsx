import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { cancelAnimation, Easing, SharedValue, useAnimatedProps, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { completionRate, useStore } from '../store';
import { colors } from '../theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);

const LINES = 7;
const STEP = 15;
const CYCLE_MS = 100_000;
const TWO_PI = Math.PI * 2;

function Contour({ index, width, height, phase, amp }: { index: number; width: number; height: number; phase: SharedValue<number>; amp: SharedValue<number> }) {
  const base = ((index + 0.5) / LINES) * height;
  const accent = index % 3 === 0;

  const animatedProps = useAnimatedProps(() => {
    let d = '';
    for (let x = 0; x <= width + STEP; x += STEP) {
      // Both terms move by whole multiples of the phase, so the loop closes without a jump.
      const y = base + (Math.sin(x * 0.008 + phase.value + index * 1.2) * 22 + Math.cos(x * 0.004 - phase.value) * 14) * amp.value;
      d += (x === 0 ? 'M' : 'L') + x + ' ' + y.toFixed(1) + ' ';
    }
    return { d };
  });

  return (
    <AnimatedPath
      animatedProps={animatedProps}
      fill="none"
      stroke={accent ? colors.rose : colors.silver}
      strokeOpacity={accent ? 0.07 : 0.05}
      strokeWidth={1}
    />
  );
}

/** Slow contour lines behind every screen. Static when reduced motion is on. */
export function AmbientField() {
  const s = useStore();
  const { width, height } = useWindowDimensions();
  const [systemReduced, setSystemReduced] = useState(false);
  const reduced = s.user.reducedMotion || systemReduced;
  const target = 0.8 + completionRate(s) * 0.5;

  const phase = useSharedValue(0);
  const amp = useSharedValue(target);

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => alive && setSystemReduced(v))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setSystemReduced);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    amp.value = reduced ? target : withTiming(target, { duration: 1500 });
  }, [target, reduced, amp]);

  useEffect(() => {
    cancelAnimation(phase);
    phase.value = 0;
    if (!reduced) {
      phase.value = withRepeat(withTiming(TWO_PI, { duration: CYCLE_MS, easing: Easing.linear }), -1, false);
    }
    return () => cancelAnimation(phase);
  }, [reduced, phase]);

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={width} height={height}>
        {Array.from({ length: LINES }, (_, i) => (
          <Contour key={i} index={i} width={width} height={height} phase={phase} amp={amp} />
        ))}
      </Svg>
    </View>
  );
}
