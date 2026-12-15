import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Card, EmptyState, Screen, SectionHeader, T } from '../src/components/ui';
import { actions, useStore } from '../src/store';
import { colors, hit, space } from '../src/theme';

const AMOUNTS = [100, 250, 500, 750];

export default function WaterScreen() {
  const s = useStore();
  const { currentMl, goalMl, logs } = s.water;
  const ratio = goalMl > 0 ? Math.min(1, currentMl / goalMl) : 0;
  const pct = Math.round(ratio * 100);
  const remaining = Math.max(0, goalMl - currentMl);

  const [sysReduced, setSysReduced] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setSysReduced);
  }, []);
  const reduced = s.user.reducedMotion || sysReduced;

  const fill = useSharedValue(ratio);
  useEffect(() => {
    fill.value = reduced ? ratio : withTiming(ratio, { duration: 600 });
  }, [ratio, reduced, fill]);
  const fillStyle = useAnimatedStyle(() => ({ height: `${fill.value * 100}%` }));

  return (
    <Screen title="HYDRATION LOG" back>
      <Card style={{ minHeight: 300, overflow: 'hidden', justifyContent: 'center', alignItems: 'center', gap: space.sm }}>
        <Animated.View pointerEvents="none" style={[styles.fill, fillStyle]}>
          <Svg width="100%" height="100%" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id="wl" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={colors.magenta} stopOpacity={0.45} />
                <Stop offset="1" stopColor={colors.magenta} stopOpacity={0.12} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#wl)" />
          </Svg>
          <View style={styles.waterline} />
        </Animated.View>

        <T v="micro" color={colors.muted}>TARGET: {goalMl} ML PER DAY</T>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm }}>
          <T v="hero">{currentMl}</T>
          <T v="title" color={colors.muted}>ML</T>
        </View>
        <T v="body" color={colors.aura}>{pct}% OF DAILY INTAKE</T>
        <T v="caption" color={colors.silver}>{remaining > 0 ? `${remaining} ML REMAINING` : 'DAILY GOAL REACHED'}</T>
      </Card>

      <View style={{ flexDirection: 'row', gap: space.sm }}>
        {AMOUNTS.map((ml) => (
          <Pressable
            key={ml}
            accessibilityRole="button"
            accessibilityLabel={`Log ${ml} millilitres of water`}
            onPress={() => actions.logWater(ml)}
            style={({ pressed }) => ({
              flex: 1,
              minHeight: hit + 8,
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: 1,
              borderColor: pressed ? colors.rose : colors.hairline,
              backgroundColor: colors.charcoal,
            })}
          >
            <T v="bodyLg">+{ml} ML</T>
          </Pressable>
        ))}
      </View>

      <View>
        <SectionHeader label="TODAY'S LOG ENTRIES" />
        {logs.length === 0 ? (
          <EmptyState title="NO WATER LOGGED" hint="TAP AN AMOUNT ABOVE TO RECORD YOUR FIRST GLASS." />
        ) : (
          <View style={{ gap: space.xs }}>
            {logs.map((log, i) => (
              <Card key={`${log.time}-${i}`} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: space.md }}>
                <T v="body" color={colors.muted}>{log.time}</T>
                <T v="bodyLg">+{log.amount} ML</T>
              </Card>
            ))}
          </View>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  waterline: { position: 'absolute', top: 0, left: 0, right: 0, height: 1, backgroundColor: colors.rose },
});
