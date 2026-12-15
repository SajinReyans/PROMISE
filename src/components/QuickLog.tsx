import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { actions, Priority, useStore, useUI } from '../store';
import { colors, hit, space } from '../theme';
import { Button, Field, Segmented, Sheet, T } from './ui';

const CATEGORIES = ['FOCUS', 'FITNESS', 'FINANCE', 'HEALTH'] as const;
const PRIORITIES: readonly Priority[] = ['HIGH', 'MEDIUM', 'LOW'];

const TITLES = { menu: 'INSTANT ENTRY', task: 'NEW TASK', expense: 'NEW EXPENSE', set: 'LOG SET' } as const;

function Tile({ kicker, label, onPress }: { kicker: string; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${kicker} ${label}`}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, pressed && { borderColor: colors.rose, opacity: 0.85 }]}
    >
      <T v="micro" color={colors.muted}>{kicker}</T>
      <T v="bodyLg" style={{ marginTop: space.xs }}>{label}</T>
    </Pressable>
  );
}

function BackLink({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Back to instant entry" onPress={onPress} style={styles.back}>
      <T v="caption" color={colors.rose}>{'< BACK'}</T>
    </Pressable>
  );
}

function Actions({ submitLabel, canSubmit, onSubmit }: { submitLabel: string; canSubmit: boolean; onSubmit: () => void }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: space.sm }}>
      <Button label="CANCEL" variant="secondary" onPress={actions.closeQuickLog} />
      <Button label={submitLabel} onPress={onSubmit} disabled={!canSubmit} />
    </View>
  );
}

function TaskForm({ fromMenu }: { fromMenu: boolean }) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('FOCUS');
  const [priority, setPriority] = useState<Priority>('MEDIUM');
  const [due, setDue] = useState('');
  const valid = title.trim().length > 0;
  const save = () => {
    if (!valid) return;
    actions.addTask({ title, category, priority, dueTime: due });
    actions.closeQuickLog();
  };
  return (
    <>
      {fromMenu ? <BackLink onPress={() => actions.setQuickLogMode('menu')} /> : null}
      <Field label="TASK" value={title} onChangeText={setTitle} placeholder="E.G. CONDUCT HYDRATION AUDIT" autoCapitalize="characters" returnKeyType="done" autoFocus />
      <View style={{ gap: space.xs }}>
        <T v="micro" color={colors.muted}>CATEGORY</T>
        <Segmented options={CATEGORIES} value={category} onChange={setCategory} />
      </View>
      <View style={{ gap: space.xs }}>
        <T v="micro" color={colors.muted}>PRIORITY</T>
        <Segmented options={PRIORITIES} value={priority} onChange={setPriority} />
      </View>
      <Field label="DUE TIME" value={due} onChangeText={setDue} placeholder="E.G. 04:00 PM (DEFAULT TODAY)" autoCapitalize="characters" returnKeyType="done" onSubmitEditing={save} />
      <Actions submitLabel="SAVE TASK" canSubmit={valid} onSubmit={save} />
    </>
  );
}

function ExpenseForm({ fromMenu }: { fromMenu: boolean }) {
  const s = useStore();
  const names = s.expenses.categories.map((c) => c.name);
  const [amount, setAmount] = useState('');
  const [desc, setDesc] = useState('');
  const [category, setCategory] = useState(names[0] ?? '');
  const parsed = parseFloat(amount);
  const valid = Number.isFinite(parsed) && parsed > 0 && desc.trim().length > 0 && category.length > 0;
  const save = () => {
    if (!valid) return;
    actions.addExpense({ amount: parsed, desc, category });
    actions.closeQuickLog();
  };
  return (
    <>
      {fromMenu ? <BackLink onPress={() => actions.setQuickLogMode('menu')} /> : null}
      <Field label={`AMOUNT (${s.user.currency})`} value={amount} onChangeText={setAmount} placeholder="850" keyboardType="decimal-pad" autoFocus />
      <Field label="DESCRIPTION" value={desc} onChangeText={setDesc} placeholder="E.G. FRESH PROTEIN SUPPLIES" autoCapitalize="characters" returnKeyType="done" onSubmitEditing={save} />
      <View style={{ gap: space.xs }}>
        <T v="micro" color={colors.muted}>CATEGORY</T>
        {names.length > 0 ? <Segmented options={names} value={category} onChange={setCategory} /> : <T v="caption" color={colors.muted}>NO CATEGORIES YET</T>}
      </View>
      <Actions submitLabel="SAVE EXPENSE" canSubmit={valid} onSubmit={save} />
    </>
  );
}

function SetForm({ fromMenu }: { fromMenu: boolean }) {
  const s = useStore();
  const names = s.fitness.recentExercises.map((e) => e.name);
  const [exercise, setExercise] = useState('');
  const [load, setLoad] = useState('');
  const [reps, setReps] = useState('');
  const loadN = parseFloat(load);
  const repsN = parseInt(reps, 10);
  const valid = exercise.trim().length > 0 && Number.isFinite(loadN) && loadN >= 0 && Number.isFinite(repsN) && repsN > 0;
  const last = s.fitness.recentExercises.find((e) => e.name === exercise.trim().toUpperCase());
  const save = () => {
    if (!valid) return;
    actions.logSet({ exercise, loadKg: loadN, reps: repsN });
    actions.closeQuickLog();
  };
  return (
    <>
      {fromMenu ? <BackLink onPress={() => actions.setQuickLogMode('menu')} /> : null}
      {names.length > 0 ? (
        <View style={{ gap: space.xs }}>
          <T v="micro" color={colors.muted}>RECENT</T>
          <Segmented options={names} value={exercise.trim().toUpperCase()} onChange={setExercise} />
        </View>
      ) : null}
      <View style={{ gap: space.xs }}>
        <Field label="EXERCISE" value={exercise} onChangeText={setExercise} placeholder="E.G. BENCH PRESS" autoCapitalize="characters" />
        {last ? <T v="micro" color={colors.muted}>LAST TOP SET: {last.topWeight}</T> : null}
      </View>
      <View style={{ flexDirection: 'row', gap: space.md }}>
        <View style={{ flex: 1 }}>
          <Field label="LOAD (KG)" value={load} onChangeText={setLoad} placeholder="95" keyboardType="decimal-pad" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="REPS" value={reps} onChangeText={setReps} placeholder="6" keyboardType="number-pad" onSubmitEditing={save} />
        </View>
      </View>
      <Actions submitLabel="SAVE SET" canSubmit={valid} onSubmit={save} />
    </>
  );
}

/** Global Quick Log sheet. Forms mount only while open, so fields reset every time it reopens. */
export function QuickLog() {
  const ui = useUI();
  const mode = ui.quickLogMode;
  // A form is "from the menu" when the user can step back. Direct opens (Tasks screen, etc.) get Cancel only.
  const [cameFromMenu, setCameFromMenu] = useState(false);

  useEffect(() => {
    if (!ui.quickLogOpen) setCameFromMenu(false);
    else if (mode === 'menu') setCameFromMenu(true);
  }, [ui.quickLogOpen, mode]);

  return (
    <Sheet visible={ui.quickLogOpen} onClose={actions.closeQuickLog} title={TITLES[mode]}>
      {!ui.quickLogOpen ? null : mode === 'menu' ? (
        <View style={styles.grid}>
          <Tile kicker="RECORD" label="+ NEW TASK" onPress={() => actions.setQuickLogMode('task')} />
          <Tile kicker="RECORD" label="+ EXPENSE" onPress={() => actions.setQuickLogMode('expense')} />
          <Tile
            kicker="HYDRATE"
            label="WATER +100ML"
            onPress={() => {
              actions.logWater(100);
              actions.closeQuickLog();
            }}
          />
          <Tile
            kicker="HYDRATE"
            label="WATER +250ML"
            onPress={() => {
              actions.logWater(250);
              actions.closeQuickLog();
            }}
          />
          <Tile
            kicker="HYDRATE"
            label="WATER +500ML"
            onPress={() => {
              actions.logWater(500);
              actions.closeQuickLog();
            }}
          />
          <Tile kicker="LOG" label="LOG SET" onPress={() => actions.setQuickLogMode('set')} />
        </View>
      ) : mode === 'task' ? (
        <TaskForm fromMenu={cameFromMenu} />
      ) : mode === 'expense' ? (
        <ExpenseForm fromMenu={cameFromMenu} />
      ) : (
        <SetForm fromMenu={cameFromMenu} />
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  tile: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: hit + space.xl,
    padding: space.md,
    backgroundColor: colors.charcoal,
    borderWidth: 1,
    borderColor: colors.hairline,
    justifyContent: 'center',
  },
  back: { minHeight: hit, justifyContent: 'center', alignSelf: 'flex-start' },
});
