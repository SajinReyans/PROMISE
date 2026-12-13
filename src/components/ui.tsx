import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { actions, todayLabel } from '../store';
import { colors, fonts, hit, space, type, TypeVariant } from '../theme';
import { AmbientField } from './AmbientField';

/* Text: every string in the app goes through this, so the face and tracking stay consistent. */
export function T({
  v = 'body',
  color = colors.silver,
  style,
  numberOfLines,
  children,
}: {
  v?: TypeVariant;
  color?: string;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  children: ReactNode;
}) {
  return (
    <Text numberOfLines={numberOfLines} style={[{ fontFamily: fonts.display, color, fontVariant: ['tabular-nums'] }, type[v], style]}>
      {children}
    </Text>
  );
}

/* Screen: scroll surface + header (date, title, Quick Log). Use `back` on module screens. */
export function Screen({ title, back, children }: { title: string; back?: boolean; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.screen}>
      <AmbientField />
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + space.lg, paddingHorizontal: space.lg, paddingBottom: space.xxxl * 2 }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            {back ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back"
                onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
                style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
              >
                <Ionicons name="chevron-back" size={22} color={colors.silver} />
              </Pressable>
            ) : null}
            <T v="micro" color={colors.muted} style={{ flex: 1 }}>{todayLabel()}</T>
            <Button label="+ QUICK LOG" onPress={() => actions.openQuickLog()} small />
          </View>
          <T v="h1" style={{ marginTop: space.md }}>{title}</T>
        </View>
        <View style={{ gap: space.xxl }}>{children}</View>
      </ScrollView>
    </View>
  );
}

export function Card({ children, style, onPress, accessibilityLabel }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; accessibilityLabel?: string }) {
  if (onPress) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.cardPressed, style]}>
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionHeader({ label, action }: { label: string; action?: { label: string; onPress: () => void } }) {
  return (
    <View style={styles.sectionHeader}>
      <T v="caption" color={colors.muted}>{label}</T>
      {action ? (
        <Pressable accessibilityRole="button" onPress={action.onPress} hitSlop={12} style={({ pressed }) => pressed && { opacity: 0.6 }}>
          <T v="caption" color={colors.rose}>{action.label}</T>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  small,
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost';
  small?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const bg = variant === 'primary' ? colors.magenta : variant === 'secondary' ? colors.charcoal : 'transparent';
  const fg = variant === 'ghost' ? colors.rose : colors.silver;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, paddingHorizontal: small ? space.md : space.xl },
        variant === 'secondary' && styles.hairlineBorder,
        variant === 'ghost' && { borderWidth: 1, borderColor: 'rgba(232, 62, 133, 0.35)' },
        pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
        disabled && { opacity: 0.4 },
        style,
      ]}
    >
      <T v={small ? 'body' : 'bodyLg'} color={fg}>{label}</T>
    </Pressable>
  );
}

export function ProgressBar({ value, color = colors.rose, height = 4 }: { value: number; color?: string; height?: number }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <View style={{ height, backgroundColor: colors.hairline, overflow: 'hidden' }}>
      <View style={{ width: `${pct}%`, height, backgroundColor: color }} />
    </View>
  );
}

export function Ring({ value, size = 120, stroke = 8, color = colors.rose, children }: { value: number; size?: number; stroke?: number; color?: string; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.hairline} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={`${c} ${c}`}
          strokeDashoffset={c * (1 - v)}
          strokeLinecap="butt"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      {children}
    </View>
  );
}

export function Checkbox({ checked, onPress, label }: { checked: boolean; onPress: () => void; label: string }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={10}
      style={({ pressed }) => [styles.checkbox, checked && { backgroundColor: colors.magenta, borderColor: colors.magenta }, pressed && { opacity: 0.7 }]}
    >
      {checked ? <Ionicons name="checkmark" size={16} color={colors.silver} /> : null}
    </Pressable>
  );
}

export function Divider() {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.hairline }} />;
}

export function Stat({ label, value, unit, color = colors.silver }: { label: string; value: string | number; unit?: string; color?: string }) {
  return (
    <View>
      <T v="micro" color={colors.muted}>{label}</T>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.xs, marginTop: 2 }}>
        <T v="title" color={color}>{value}</T>
        {unit ? <T v="caption" color={colors.muted}>{unit}</T> : null}
      </View>
    </View>
  );
}

export function Segmented<V extends string>({ options, value, onChange }: { options: readonly V[]; value: V; onChange: (v: V) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
      {options.map((o) => {
        const active = o === value;
        return (
          <Pressable
            key={o}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(o)}
            style={({ pressed }) => [styles.chip, active && { borderColor: colors.rose, backgroundColor: colors.plum }, pressed && { opacity: 0.7 }]}
          >
            <T v="caption" color={active ? colors.silver : colors.muted}>{o}</T>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: space.xs }}>
      <T v="micro" color={colors.muted}>{label}</T>
      <TextInput
        placeholderTextColor="rgba(150, 144, 159, 0.6)"
        selectionColor={colors.rose}
        {...props}
        style={[styles.input, props.style]}
      />
    </View>
  );
}

export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Pressable accessibilityLabel="Close" style={styles.overlay} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + space.xl }]}>
          <View style={styles.sheetHeader}>
            <T v="title">{title}</T>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}>
              <Ionicons name="close" size={22} color={colors.muted} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: space.lg }}>{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: { label: string; onPress: () => void } }) {
  return (
    <Card style={{ alignItems: 'flex-start', gap: space.sm }}>
      <T v="title">{title}</T>
      {hint ? <T v="body" color={colors.muted}>{hint}</T> : null}
      {action ? <Button label={action.label} onPress={action.onPress} variant="ghost" small style={{ marginTop: space.sm }} /> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.void },
  header: {
    paddingBottom: space.xl,
    marginBottom: space.xxl,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.hairline,
  },
  iconBtn: { width: hit, height: hit, alignItems: 'center', justifyContent: 'center', marginLeft: -space.md },
  pressed: { opacity: 0.6 },
  card: { backgroundColor: colors.charcoal, borderWidth: 1, borderColor: colors.hairline, padding: space.xl },
  cardPressed: { borderColor: 'rgba(232, 62, 133, 0.5)' },
  hairlineBorder: { borderWidth: 1, borderColor: colors.hairline },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space.sm },
  button: { minHeight: hit, alignItems: 'center', justifyContent: 'center' },
  checkbox: { width: 26, height: 26, borderWidth: 1.5, borderColor: colors.muted, alignItems: 'center', justifyContent: 'center' },
  chip: { minHeight: 36, paddingHorizontal: space.md, justifyContent: 'center', borderWidth: 1, borderColor: colors.hairline },
  input: {
    minHeight: hit,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.void,
    color: colors.silver,
    fontFamily: fonts.display,
    fontSize: 20,
    letterSpacing: 1,
    paddingHorizontal: space.md,
  },
  overlay: { flex: 1, backgroundColor: colors.overlay },
  sheet: { backgroundColor: colors.charcoal, borderTopWidth: 1, borderColor: colors.hairline, padding: space.xxl, maxHeight: '90%' },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: space.md,
    marginBottom: space.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.hairline,
  },
});
