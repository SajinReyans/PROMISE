import React, { useMemo, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { Button, Card, Checkbox, EmptyState, Field, Screen, SectionHeader, Segmented, Sheet, T } from '../../src/components/ui';
import { actions, Habit, useStore } from '../../src/store';
import { colors, space } from '../../src/theme';

const CATEGORIES = ['HEALTH', 'FITNESS', 'RECOVERY', 'DISCIPLINE', 'FOCUS'] as const;
type Category = (typeof CATEGORIES)[number];

const DAYS = 30;
const STEPS = 4;

/** Share of habits whose current run covers the day that was `i` days ago. */
function coverage(habits: Habit[], i: number): number {
  if (habits.length === 0) return 0;
  const n = habits.filter((h) => (h.doneToday ? i < h.streak : i >= 1 && i <= h.streak)).length;
  return n / habits.length;
}

function ConsistencyStrip({ habits }: { habits: Habit[] }) {
  // Oldest on the left, today on the right.
  const shares = useMemo(() => Array.from({ length: DAYS }, (_, k) => coverage(habits, DAYS - 1 - k)), [habits]);
  const doneToday = habits.filter((h) => h.doneToday).length;

  return (
    <Card style={{ gap: space.md }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T v="caption" color={colors.muted}>LAST 30 DAYS</T>
        <T v="caption" color={colors.rose}>TODAY {doneToday} OF {habits.length}</T>
      </View>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Consistency over the last 30 days. Today ${doneToday} of ${habits.length} habits done.`}
        style={{ flexDirection: 'row', gap: 2 }}
      >
        {shares.map((share, k) => {
          const step = Math.ceil(share * STEPS) / STEPS; // stepped: 0, .25, .5, .75, 1
          return (
            <View
              key={k}
              style={{
                flex: 1,
                height: 28,
                backgroundColor: step > 0 ? `rgba(232, 62, 133, ${0.2 + step * 0.8})` : colors.void,
                borderWidth: step > 0 ? 0 : 1,
                borderColor: colors.hairline,
              }}
            />
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T v="micro" color={colors.muted}>30 DAYS AGO</T>
        <T v="micro" color={colors.muted}>TODAY</T>
      </View>
    </Card>
  );
}

function HabitRow({ habit }: { habit: Habit }) {
  const confirmDelete = () =>
    Alert.alert('REMOVE HABIT', `${habit.title}\nThis removes the habit and its streak.`, [
      { text: 'CANCEL', style: 'cancel' },
      { text: 'REMOVE', style: 'destructive', onPress: () => actions.deleteHabit(habit.id) },
    ]);

  return (
    <Pressable
      onLongPress={confirmDelete}
      delayLongPress={450}
      accessibilityLabel={`${habit.title}, ${habit.category}, streak ${habit.streak} days, best ${habit.bestStreak} days`}
      accessibilityHint="Long press to remove"
      accessibilityActions={[{ name: 'longpress', label: 'Remove habit' }]}
      onAccessibilityAction={(e) => e.nativeEvent.actionName === 'longpress' && confirmDelete()}
      style={({ pressed }) => [
        {
          backgroundColor: colors.charcoal,
          borderWidth: 1,
          borderColor: habit.doneToday ? 'rgba(232, 62, 133, 0.4)' : colors.hairline,
          padding: space.lg,
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.md,
          minHeight: 44,
        },
        pressed && { opacity: 0.85 },
      ]}
    >
      <Checkbox checked={habit.doneToday} onPress={() => actions.toggleHabit(habit.id)} label={`${habit.doneToday ? 'Uncheck' : 'Check in'} ${habit.title}`} />
      <View style={{ flex: 1, gap: space.xs }}>
        <T v="bodyLg" numberOfLines={2}>{habit.title}</T>
        <T v="micro" color={colors.muted}>{habit.category}</T>
        <View style={{ flexDirection: 'row', gap: space.lg }}>
          <T v="caption" color={colors.rose}>STREAK {habit.streak} DAYS</T>
          <T v="caption" color={colors.muted}>BEST {habit.bestStreak} DAYS</T>
        </View>
      </View>
    </Pressable>
  );
}

export default function HabitsScreen() {
  const s = useStore();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<Category>('HEALTH');

  const close = () => {
    setOpen(false);
    setTitle('');
    setCategory('HEALTH');
  };
  const save = () => {
    if (!title.trim()) return;
    actions.addHabit({ title, category });
    close();
  };

  return (
    <Screen title="HABIT CONSISTENCY">
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md }}>
        <T v="caption" color={colors.muted}>DAILY CHECK-IN</T>
        <Button label="+ NEW HABIT" small onPress={() => setOpen(true)} />
      </View>

      {s.habits.length === 0 ? (
        <EmptyState title="NO HABITS YET" hint="ADD A HABIT TO START A STREAK." action={{ label: '+ NEW HABIT', onPress: () => setOpen(true) }} />
      ) : (
        <>
          <ConsistencyStrip habits={s.habits} />
          <View>
            <SectionHeader label="HABITS" />
            <View style={{ gap: space.sm }}>
              {s.habits.map((h) => (
                <HabitRow key={h.id} habit={h} />
              ))}
            </View>
          </View>
        </>
      )}

      <Sheet visible={open} onClose={close} title="NEW HABIT">
        <Field label="TITLE" value={title} onChangeText={setTitle} placeholder="E.G. 10-MIN WALK AFTER LUNCH" autoCapitalize="characters" returnKeyType="done" onSubmitEditing={save} accessibilityLabel="Habit title" />
        <View style={{ gap: space.xs }}>
          <T v="micro" color={colors.muted}>CATEGORY</T>
          <Segmented options={CATEGORIES} value={category} onChange={setCategory} />
        </View>
        <Button label="ADD HABIT" onPress={save} disabled={!title.trim()} />
      </Sheet>
    </Screen>
  );
}
