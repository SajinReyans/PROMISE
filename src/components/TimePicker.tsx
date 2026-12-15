import React, { ComponentRef, useEffect, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { clock12 } from '../lib/dates';
import { colors, hit, space } from '../theme';
import { T } from './ui';

const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;
const MINUTES = Array.from({ length: 60 }, (_, i) => i);
const ITEM_H = 40;
const VISIBLE_HEIGHT = ITEM_H * 3;

export function minutesToParts(totalMins: number): { hour12: number; minute: number; period: 'AM' | 'PM' } {
  const norm = ((Math.round(totalMins) % 1440) + 1440) % 1440;
  const h24 = Math.floor(norm / 60);
  const minute = norm % 60;
  const period: 'AM' | 'PM' = h24 < 12 ? 'AM' : 'PM';
  const hour12 = ((h24 + 11) % 12) + 1;
  return { hour12, minute, period };
}

export function partsToMinutes(hour12: number, minute: number, period: 'AM' | 'PM'): number {
  const h = (hour12 % 12) + (period === 'PM' ? 12 : 0);
  return h * 60 + minute;
}

interface TimePickerProps {
  label: string;
  valueMinutes: number;
  onChange: (minutes: number) => void;
}

export function TimePicker({ label, valueMinutes, onChange }: TimePickerProps) {
  const { hour12, minute, period } = minutesToParts(valueMinutes);
  const hourRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const minRef = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    const hIdx = HOURS.indexOf(hour12 as (typeof HOURS)[number]);
    if (hIdx >= 0) {
      hourRef.current?.scrollTo({ y: Math.max(0, (hIdx - 1) * ITEM_H), animated: false });
    }
    minRef.current?.scrollTo({ y: Math.max(0, (minute - 1) * ITEM_H), animated: false });
  }, [hour12, minute]);

  return (
    <View style={styles.wrap}>
      <View style={styles.topRow}>
        <T v="micro" color={colors.muted}>{label}</T>
        <T v="title" color={colors.aura}>{clock12(valueMinutes)}</T>
      </View>

      <View style={styles.wheelsRow}>
        {/* Scrollable Hour Wheel */}
        <View style={styles.wheelCol}>
          <T v="micro" color={colors.muted} style={styles.colLabel}>HR</T>
          <ScrollView
            ref={hourRef}
            nestedScrollEnabled
            showsVerticalScrollIndicator={false}
            snapToInterval={ITEM_H}
            decelerationRate="fast"
            style={styles.scroll}
          >
            {HOURS.map((h) => {
              const selected = h === hour12;
              return (
                <Pressable
                  key={h}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${label} hour ${h}`}
                  onPress={() => onChange(partsToMinutes(h, minute, period))}
                  style={[styles.item, selected && styles.selectedItem]}
                >
                  <T v="bodyLg" color={selected ? colors.silver : colors.muted}>{String(h).padStart(2, '0')}</T>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <T v="title" color={colors.muted} style={{ marginTop: space.md }}>:</T>

        {/* Scrollable Minute Wheel */}
        <View style={styles.wheelCol}>
          <T v="micro" color={colors.muted} style={styles.colLabel}>MIN</T>
          <ScrollView
            ref={minRef}
            nestedScrollEnabled
            showsVerticalScrollIndicator={false}
            snapToInterval={ITEM_H}
            decelerationRate="fast"
            style={styles.scroll}
          >
            {MINUTES.map((m) => {
              const selected = m === minute;
              return (
                <Pressable
                  key={m}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${label} minute ${String(m).padStart(2, '0')}`}
                  onPress={() => onChange(partsToMinutes(hour12, m, period))}
                  style={[styles.item, selected && styles.selectedItem]}
                >
                  <T v="bodyLg" color={selected ? colors.silver : colors.muted}>{String(m).padStart(2, '0')}</T>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* AM / PM Toggle */}
        <View style={styles.periodCol}>
          <T v="micro" color={colors.muted} style={styles.colLabel}>AM/PM</T>
          <View style={styles.periodStack}>
            {(['AM', 'PM'] as const).map((p) => {
              const selected = period === p;
              return (
                <Pressable
                  key={p}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${label} ${p}`}
                  onPress={() => onChange(partsToMinutes(hour12, minute, p))}
                  style={[styles.periodBtn, selected && styles.selectedItem]}
                >
                  <T v="bodyLg" color={selected ? colors.silver : colors.muted}>{p}</T>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.void,
    padding: space.md,
    gap: space.sm,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  wheelsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  wheelCol: {
    flex: 1,
  },
  periodCol: {
    width: 76,
  },
  colLabel: {
    textAlign: 'center',
    marginBottom: space.xs,
  },
  scroll: {
    height: VISIBLE_HEIGHT,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.charcoal,
  },
  item: {
    height: ITEM_H,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.hairline,
  },
  periodStack: {
    height: VISIBLE_HEIGHT,
    gap: space.xs,
    justifyContent: 'center',
  },
  periodBtn: {
    flex: 1,
    minHeight: hit,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.charcoal,
  },
  selectedItem: {
    backgroundColor: colors.plum,
    borderColor: colors.rose,
    borderWidth: 1,
  },
});
