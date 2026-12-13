import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Alert, Pressable, Switch, View, Platform } from 'react-native';
import { Button, Card, Divider, Field, Screen, SectionHeader, Sheet, T } from '../../src/components/ui';
import { actions, formatNumber, ModuleKey, useStore } from '../../src/store';
import { colors, hit, space } from '../../src/theme';

const MODULES: { key: ModuleKey; label: string }[] = [
  { key: 'tasks', label: 'TASKS' },
  { key: 'habits', label: 'HABITS' },
  { key: 'fitness', label: 'FITNESS' },
  { key: 'expenses', label: 'EXPENSES' },
  { key: 'books', label: 'BOOKS' },
  { key: 'water', label: 'WATER' },
  { key: 'sleep', label: 'SLEEP' },
];

const track = { false: colors.hairline, true: colors.magenta };

function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <Switch value={value} onValueChange={onChange} accessibilityLabel={label} trackColor={track} thumbColor={colors.silver} ios_backgroundColor={colors.hairline} {...webThumb} />
  );
}

// react-native-web ignores thumbColor for the on state and defaults to teal.
const webThumb = Platform.OS === 'web' ? { activeThumbColor: colors.silver } : {};

function Row({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={{ minHeight: hit, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md }}>
      <View style={{ flex: 1 }}>
        <T v="bodyLg">{title}</T>
        {hint ? <T v="caption" color={colors.muted}>{hint}</T> : null}
      </View>
      {children}
    </View>
  );
}

function StepBtn({ icon, label, onPress, disabled }: { icon: 'remove' | 'add'; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        { width: hit, height: hit, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.void },
        pressed && { opacity: 0.6 },
        disabled && { opacity: 0.35 },
      ]}
    >
      <Ionicons name={icon} size={20} color={colors.silver} />
    </Pressable>
  );
}

function Stepper({ value, unit, onDec, onInc, decLabel, incLabel, decDisabled, incDisabled }: {
  value: string; unit: string; onDec: () => void; onInc: () => void; decLabel: string; incLabel: string; decDisabled?: boolean; incDisabled?: boolean;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
      <StepBtn icon="remove" label={decLabel} onPress={onDec} disabled={decDisabled} />
      <View style={{ minWidth: 64, alignItems: 'center' }}>
        <T v="title">{value}</T>
        <T v="micro" color={colors.muted}>{unit}</T>
      </View>
      <StepBtn icon="add" label={incLabel} onPress={onInc} disabled={incDisabled} />
    </View>
  );
}

export default function ProfileScreen() {
  const s = useStore();
  const u = s.user;
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(u.name);

  const saveName = () => {
    const next = name.trim();
    if (!next) return;
    actions.updateUser({ name: next });
    setEditing(false);
  };

  const confirmReset = () =>
    Alert.alert('RESET ALL DATA', 'This replaces everything with the starting data. It cannot be undone.', [
      { text: 'CANCEL', style: 'cancel' },
      { text: 'RESET ALL DATA', style: 'destructive', onPress: () => actions.resetAll() },
    ]);

  return (
    <Screen title="PROFILE & PREFERENCES">
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
        <View style={{ width: 56, height: 56, backgroundColor: colors.plum, borderWidth: 1, borderColor: colors.rose, alignItems: 'center', justifyContent: 'center' }}>
          {u.name.trim() ? <T v="h1" color={colors.rose}>{u.name.trim()[0].toUpperCase()}</T> : <Ionicons name="person-outline" size={26} color={colors.rose} />}
        </View>
        <View style={{ flex: 1 }}>
          {u.name.trim() ? <T v="title">{u.name}</T> : <T v="title" color={colors.muted}>ADD YOUR NAME</T>}
          {u.email ? <T v="caption" color={colors.muted}>{u.email}</T> : null}
          <T v="caption" color={colors.muted}>{u.timezone ? `${u.timezone} / ${u.currency}` : u.currency}</T>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={u.name.trim() ? 'Edit name' : 'Add your name'}
          onPress={() => { setName(u.name); setEditing(true); }}
          style={({ pressed }) => [{ width: hit, height: hit, alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.6 }]}
        >
          <Ionicons name="create-outline" size={22} color={colors.rose} />
        </Pressable>
      </Card>

      <View>
        <SectionHeader label="PREFERENCES" />
        <Card style={{ gap: space.md }}>
          <Row title="REDUCED MOTION" hint="STOPS AMBIENT ANIMATION">
            <Toggle value={u.reducedMotion} onChange={(v) => actions.updateUser({ reducedMotion: v })} label="Reduced motion" />
          </Row>
          <Divider />
          <Row title="DAILY WATER GOAL" hint="MINIMUM 1,000 ML">
            <Stepper
              value={formatNumber(u.waterGoalMl)}
              unit="ML"
              decLabel="Decrease water goal by 250 millilitres"
              incLabel="Increase water goal by 250 millilitres"
              decDisabled={u.waterGoalMl <= 1000}
              onDec={() => actions.updateUser({ waterGoalMl: Math.max(1000, u.waterGoalMl - 250) })}
              onInc={() => actions.updateUser({ waterGoalMl: u.waterGoalMl + 250 })}
            />
          </Row>
          <Divider />
          <Row title="SLEEP GOAL" hint="5 TO 10 HOURS">
            <Stepper
              value={u.sleepGoalHours.toFixed(1)}
              unit="HRS"
              decLabel="Decrease sleep goal by half an hour"
              incLabel="Increase sleep goal by half an hour"
              decDisabled={u.sleepGoalHours <= 5}
              incDisabled={u.sleepGoalHours >= 10}
              onDec={() => actions.updateUser({ sleepGoalHours: Math.max(5, u.sleepGoalHours - 0.5) })}
              onInc={() => actions.updateUser({ sleepGoalHours: Math.min(10, u.sleepGoalHours + 0.5) })}
            />
          </Row>
        </Card>
      </View>

      <View>
        <SectionHeader label="ACTIVE MODULES" />
        <Card style={{ gap: space.sm }}>
          {MODULES.map((mod, i) => (
            <React.Fragment key={mod.key}>
              {i > 0 ? <Divider /> : null}
              <Row title={mod.label}>
                <Toggle value={u.activeModules[mod.key]} onChange={() => actions.toggleModule(mod.key)} label={`${mod.label} module`} />
              </Row>
            </React.Fragment>
          ))}
        </Card>
      </View>

      <View>
        <SectionHeader label="DATA" />
        <View style={{ gap: space.sm }}>
          <Button label="EXPORT DATA" variant="secondary" onPress={() => { void actions.exportData(); }} />
          <Button label="RESET ALL DATA" variant="ghost" onPress={confirmReset} />
        </View>
      </View>

      <T v="micro" color={colors.muted} style={{ textAlign: 'center' }}>V1.0</T>

      <Sheet visible={editing} onClose={() => setEditing(false)} title="EDIT NAME">
        <Field label="NAME" value={name} onChangeText={setName} autoFocus autoCapitalize="words" returnKeyType="done" onSubmitEditing={saveName} />
        <Button label="SAVE" onPress={saveName} disabled={!name.trim()} />
      </Sheet>
    </Screen>
  );
}
