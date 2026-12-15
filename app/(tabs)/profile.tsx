import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Image, Platform, Pressable, Switch, View } from 'react-native';
import { ProfileImagePicker } from '../../src/components/ProfileImagePicker';
import { Button, Card, Divider, Field, Screen, SectionHeader, Sheet, T } from '../../src/components/ui';
import { useAuth } from '../../src/context/AuthContext';
import { normalizeAuthError } from '../../src/lib/errors';
import { actions, formatNumber, ModuleKey, useStore, useUI } from '../../src/store';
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
  const ui = useUI();
  const { signOut } = useAuth();
  const u = s.user;

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(u.name);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  // Annual reading goal editor sheet
  const [goalOpen, setGoalOpen] = useState(false);
  const [goalDraft, setGoalDraft] = useState(String(s.books.goalThisYear));

  // Complete Reset Flow (Step 1: confirm warning -> Step 2: password re-auth)
  const [resetStep, setResetStep] = useState<null | 'confirm' | 'password'>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetResult, setResetResult] = useState<string | null>(null);

  const syncLabel =
    ui.sync.status === 'syncing'
      ? 'SYNCING...'
      : ui.sync.status === 'offline'
        ? `OFFLINE (${ui.sync.pendingCount} PENDING)`
        : ui.sync.status === 'error'
          ? `SYNC ISSUE (${ui.sync.pendingCount} PENDING)`
          : ui.sync.pendingCount > 0
            ? `${ui.sync.pendingCount} PENDING`
            : 'SYNCED';

  const saveName = () => {
    const next = name.trim();
    if (!next) return;
    actions.updateUser({ name: next });
    setEditing(false);
  };

  const saveBooksGoal = () => {
    const n = Number.parseInt(goalDraft, 10);
    if (!Number.isFinite(n) || n < 1) return;
    actions.setBooksGoal(n);
    setGoalOpen(false);
  };

  const openResetFlow = () => {
    setResetError(null);
    setResetPassword('');
    setResetStep('confirm');
  };

  const executeReset = async () => {
    if (!resetPassword) {
      setResetError('ENTER YOUR PASSWORD TO CONFIRM.');
      return;
    }
    setResetBusy(true);
    setResetError(null);
    try {
      await actions.resetAllWithPassword(resetPassword);
      setResetStep(null);
      setResetPassword('');
      setResetResult('ALL PROMISE DATA HAS BEEN RESET TO DEFAULTS.');
    } catch (err) {
      setResetError(normalizeAuthError(err).message);
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <Screen title="PROFILE & PREFERENCES">
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Change profile picture"
          onPress={() => setAvatarOpen(true)}
          style={({ pressed }) => [
            {
              width: 60,
              height: 60,
              backgroundColor: colors.plum,
              borderWidth: 1,
              borderColor: colors.rose,
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
            },
            pressed && { opacity: 0.75 },
          ]}
        >
          {u.avatarUrl ? (
            <Image source={{ uri: u.avatarUrl }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
          ) : u.name.trim() ? (
            <T v="h1" color={colors.rose}>{u.name.trim()[0].toUpperCase()}</T>
          ) : (
            <Ionicons name="person-outline" size={26} color={colors.rose} />
          )}
        </Pressable>
        <View style={{ flex: 1 }}>
          {u.name.trim() ? <T v="title">{u.name}</T> : <T v="title" color={colors.muted}>ADD YOUR NAME</T>}
          {u.email ? <T v="caption" color={colors.muted}>{u.email}</T> : null}
          <T v="caption" color={colors.muted}>{u.timezone ? `${u.timezone} / ${u.currency}` : u.currency}</T>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Manage profile picture"
            onPress={() => setAvatarOpen(true)}
            style={({ pressed }) => [{ width: hit, height: hit, alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.6 }]}
          >
            <Ionicons name="camera-outline" size={20} color={colors.aura} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={u.name.trim() ? 'Edit name' : 'Add your name'}
            onPress={() => { setName(u.name); setEditing(true); }}
            style={({ pressed }) => [{ width: hit, height: hit, alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.6 }]}
          >
            <Ionicons name="create-outline" size={22} color={colors.rose} />
          </Pressable>
        </View>
      </Card>

      {resetResult ? (
        <Card style={{ borderColor: colors.aura, gap: space.xs }}>
          <T v="caption" color={colors.aura}>{resetResult}</T>
        </Card>
      ) : null}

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
          <Divider />
          <Row
            title="ANNUAL READING GOAL"
            hint={`PROGRESS: ${s.books.readThisYear} OF ${s.books.goalThisYear} COMPLETED`}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
              <Stepper
                value={String(s.books.goalThisYear)}
                unit="BOOKS"
                decLabel="Decrease annual reading goal by 1 book"
                incLabel="Increase annual reading goal by 1 book"
                decDisabled={s.books.goalThisYear <= 1}
                onDec={() => actions.setBooksGoal(Math.max(1, s.books.goalThisYear - 1))}
                onInc={() => actions.setBooksGoal(s.books.goalThisYear + 1)}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Set custom annual reading goal"
                onPress={() => { setGoalDraft(String(s.books.goalThisYear)); setGoalOpen(true); }}
                style={({ pressed }) => [{ width: hit, height: hit, alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.6 }]}
              >
                <Ionicons name="create-outline" size={18} color={colors.rose} />
              </Pressable>
            </View>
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
          <Button label="RESET ALL DATA" variant="ghost" onPress={openResetFlow} />
        </View>
      </View>

      <View>
        <SectionHeader label="ACCOUNT & SYNC" />
        <Card style={{ gap: space.md }}>
          <Row title="CLOUD SYNC" hint={ui.sync.lastError ?? (ui.sync.lastSyncedAt ? `LAST SYNCED ${new Date(ui.sync.lastSyncedAt).toLocaleTimeString()}` : undefined)}>
            <T v="caption" color={ui.sync.status === 'error' ? colors.rose : colors.aura}>{syncLabel}</T>
          </Row>
          <Divider />
          <View style={{ gap: space.sm }}>
            <Button label="SYNC NOW" variant="secondary" onPress={() => { void actions.syncNow(); }} disabled={ui.sync.status === 'syncing'} />
            <Button
              label={signingOut ? 'SIGNING OUT...' : 'SIGN OUT'}
              variant="ghost"
              disabled={signingOut}
              onPress={() => {
                setSigningOut(true);
                void signOut().finally(() => setSigningOut(false));
              }}
            />
          </View>
        </Card>
      </View>

      <T v="micro" color={colors.muted} style={{ textAlign: 'center' }}>V1.0</T>

      {/* Edit Name Sheet */}
      <Sheet visible={editing} onClose={() => setEditing(false)} title="EDIT NAME">
        <Field label="NAME" value={name} onChangeText={setName} autoFocus autoCapitalize="words" returnKeyType="done" onSubmitEditing={saveName} />
        <Button label="SAVE" onPress={saveName} disabled={!name.trim()} />
      </Sheet>

      {/* Annual Reading Goal Custom Input Sheet */}
      <Sheet visible={goalOpen} onClose={() => setGoalOpen(false)} title="ANNUAL READING GOAL">
        <Field
          label="BOOKS PER YEAR"
          value={goalDraft}
          onChangeText={(t) => setGoalDraft(t.replace(/[^0-9]/g, ''))}
          keyboardType="number-pad"
          placeholder="12"
          autoFocus
          returnKeyType="done"
          onSubmitEditing={saveBooksGoal}
        />
        <Button label="SAVE GOAL" onPress={saveBooksGoal} disabled={!goalDraft.trim() || Number.parseInt(goalDraft, 10) < 1} />
      </Sheet>

      {/* Profile Image Picker Sheet */}
      <ProfileImagePicker
        visible={avatarOpen}
        currentAvatarUrl={u.avatarUrl}
        userName={u.name}
        onClose={() => setAvatarOpen(false)}
        onUpload={(asset) => actions.uploadAvatar(asset)}
        onRemove={() => actions.removeAvatar()}
      />

      {/* Reset Confirmation Step 1 */}
      <Sheet visible={resetStep === 'confirm'} onClose={() => setResetStep(null)} title="RESET ALL DATA">
        <Card style={{ gap: space.sm, borderColor: colors.rose }}>
          <T v="micro" color={colors.rose}>DESTRUCTIVE ACTION</T>
          <T v="body">
            ARE YOU SURE YOU WANT TO DELETE ALL THE DATA ASSOCIATED WITH YOUR PROMISE PROFILE? THIS ACTION CANNOT BE UNDONE.
          </T>
        </Card>
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: space.sm }}>
          <Button label="CANCEL" variant="secondary" onPress={() => setResetStep(null)} />
          <Button label="CONTINUE" onPress={() => setResetStep('password')} />
        </View>
      </Sheet>

      {/* Reset Confirmation Step 2 (Password Reauthentication) */}
      <Sheet
        visible={resetStep === 'password'}
        onClose={() => { if (!resetBusy) setResetStep(null); }}
        title="CONFIRM PASSWORD"
      >
        <T v="body" color={colors.muted}>
          ENTER YOUR ACCOUNT PASSWORD TO REAUTHENTICATE AND PERMANENTLY RESET ALL YOUR DATA.
        </T>
        <Field
          label="ACCOUNT PASSWORD"
          value={resetPassword}
          onChangeText={(v) => { setResetPassword(v); setResetError(null); }}
          secureTextEntry
          autoCapitalize="none"
          placeholder="••••••••"
          autoFocus
          returnKeyType="done"
          onSubmitEditing={() => { void executeReset(); }}
        />
        {resetError ? <T v="caption" color={colors.rose}>{resetError}</T> : null}
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: space.sm }}>
          <Button label="CANCEL" variant="secondary" onPress={() => setResetStep(null)} disabled={resetBusy} />
          <Button
            label={resetBusy ? 'RESETTING...' : 'CONFIRM RESET'}
            onPress={() => { void executeReset(); }}
            disabled={resetBusy || !resetPassword}
          />
        </View>
      </Sheet>
    </Screen>
  );
}
