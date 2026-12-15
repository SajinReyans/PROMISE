import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import FlameCelebration from '../../src/components/animations/FlameCelebration';
import { HabitEditor } from '../../src/components/HabitEditor';
import { HabitHistoryEditor } from '../../src/components/HabitHistoryEditor';
import { Button, Card, Checkbox, EmptyState, Screen, SectionHeader, Sheet, T } from '../../src/components/ui';
import { useFlameCelebration } from '../../src/hooks/useFlameCelebration';
import { formatLocalDateShort, shiftDateKey } from '../../src/lib/dates';
import { actions, dayKey, Habit, useStore } from '../../src/store';
import { colors, hit, space } from '../../src/theme';

const DAYS = 30;
const STEPS = 4;

/** Share of habits completed on `dateStr` (using habit_logs when available, else streak). */
function coverageOnDate(habits: Habit[], dateStr: string, daysAgo: number, habitHistory?: Record<string, string[]>): number {
  if (habits.length === 0) return 0;
  const n = habits.filter((h) => {
    const dates = habitHistory?.[h.id];
    if (dates) return dates.includes(dateStr);
    return h.doneToday ? daysAgo < h.streak : daysAgo >= 1 && daysAgo <= h.streak;
  }).length;
  return n / habits.length;
}

function ConsistencyStrip({
  habits,
  habitHistory,
  onSelectDate,
}: {
  habits: Habit[];
  habitHistory?: Record<string, string[]>;
  onSelectDate: (dateStr: string) => void;
}) {
  const today = dayKey();
  // Oldest on the left, today on the right.
  const entries = useMemo(
    () =>
      Array.from({ length: DAYS }, (_, k) => {
        const daysAgo = DAYS - 1 - k;
        const dateStr = shiftDateKey(today, -daysAgo);
        return { dateStr, share: coverageOnDate(habits, dateStr, daysAgo, habitHistory) };
      }),
    [habits, habitHistory, today],
  );
  const doneToday = habits.filter((h) => h.doneToday).length;

  return (
    <Card style={{ gap: space.md }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T v="caption" color={colors.muted}>LAST 30 DAYS (TAP A DAY TO EDIT)</T>
        <T v="caption" color={colors.rose}>TODAY {doneToday} OF {habits.length}</T>
      </View>
      <View style={{ flexDirection: 'row', gap: 2 }}>
        {entries.map(({ dateStr, share }) => {
          const step = Math.ceil(share * STEPS) / STEPS; // stepped: 0, .25, .5, .75, 1
          return (
            <Pressable
              key={dateStr}
              accessibilityRole="button"
              accessibilityLabel={`Edit habits for ${dateStr}`}
              onPress={() => onSelectDate(dateStr)}
              style={({ pressed }) => [
                {
                  flex: 1,
                  height: 32,
                  backgroundColor: step > 0 ? `rgba(232, 62, 133, ${0.2 + step * 0.8})` : colors.void,
                  borderWidth: step > 0 ? 0 : 1,
                  borderColor: colors.hairline,
                },
                pressed && { opacity: 0.6 },
              ]}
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

function HabitRow({
  habit,
  onToggleToday,
  onEdit,
  onHistory,
  onDelete,
}: {
  habit: Habit;
  onToggleToday: () => void;
  onEdit: () => void;
  onHistory: () => void;
  onDelete: () => void;
}) {
  return (
    <View
      style={{
        backgroundColor: colors.charcoal,
        borderWidth: 1,
        borderColor: habit.doneToday ? 'rgba(232, 62, 133, 0.4)' : colors.hairline,
        padding: space.lg,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        minHeight: hit,
      }}
    >
      <Checkbox
        checked={habit.doneToday}
        onPress={onToggleToday}
        label={`${habit.doneToday ? 'Uncheck' : 'Check in'} ${habit.title}`}
      />
      <Pressable
        onPress={onHistory}
        accessibilityRole="button"
        accessibilityLabel={`${habit.title}, ${habit.category}, streak ${habit.streak} days. Open history`}
        style={{ flex: 1, gap: space.xs }}
      >
        <T v="bodyLg" numberOfLines={2}>{habit.title}</T>
        <T v="micro" color={colors.muted}>{habit.category}</T>
        <View style={{ flexDirection: 'row', gap: space.lg }}>
          <T v="caption" color={colors.rose}>STREAK {habit.streak} DAYS</T>
          <T v="caption" color={colors.muted}>BEST {habit.bestStreak} DAYS</T>
        </View>
      </Pressable>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`History for ${habit.title}`}
          onPress={onHistory}
          style={({ pressed }) => [{ width: hit, height: hit, alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.6 }]}
        >
          <Ionicons name="calendar-outline" size={20} color={colors.aura} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Edit ${habit.title}`}
          onPress={onEdit}
          style={({ pressed }) => [{ width: hit, height: hit, alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.6 }]}
        >
          <Ionicons name="create-outline" size={20} color={colors.silver} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Delete ${habit.title}`}
          onPress={onDelete}
          style={({ pressed }) => [{ width: hit, height: hit, alignItems: 'center', justifyContent: 'center', marginRight: -space.sm }, pressed && { opacity: 0.6 }]}
        >
          <Ionicons name="trash-outline" size={20} color={colors.muted} />
        </Pressable>
      </View>
    </View>
  );
}

export default function HabitsScreen() {
  const s = useStore();
  const { celebrate, flameProps } = useFlameCelebration();
  const [createOpen, setCreateOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [historyHabitId, setHistoryHabitId] = useState<string | null>(null);
  const [deletingHabit, setDeletingHabit] = useState<Habit | null>(null);
  const [selectedStripDate, setSelectedStripDate] = useState<string | null>(null);

  const historyHabit = useMemo(
    () => s.habits.find((h) => h.id === historyHabitId) ?? null,
    [s.habits, historyHabitId],
  );

  const handleToggleToday = (habitId: string) => {
    const today = dayKey();
    const res = actions.toggleHabit(habitId, today);
    if (res && res.isToday && res.done) {
      celebrate({
        habitId: res.habitId,
        habitName: res.habitTitle,
        streak: res.streak,
        dateKey: res.targetDate,
      });
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen title="HABIT CONSISTENCY">
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md }}>
          <T v="caption" color={colors.muted}>DAILY CHECK-IN</T>
          <Button label="+ NEW HABIT" small onPress={() => setCreateOpen(true)} />
        </View>

        {s.habits.length === 0 ? (
          <EmptyState title="NO HABITS YET" hint="ADD A HABIT TO START A STREAK." action={{ label: '+ NEW HABIT', onPress: () => setCreateOpen(true) }} />
        ) : (
          <>
            <ConsistencyStrip
              habits={s.habits}
              habitHistory={s.habitHistory}
              onSelectDate={(dateStr) => setSelectedStripDate(dateStr)}
            />
            <View>
              <SectionHeader label="HABITS" />
              <View style={{ gap: space.sm }}>
                {s.habits.map((h) => (
                  <HabitRow
                    key={h.id}
                    habit={h}
                    onToggleToday={() => handleToggleToday(h.id)}
                    onEdit={() => setEditingHabit(h)}
                    onHistory={() => setHistoryHabitId(h.id)}
                    onDelete={() => setDeletingHabit(h)}
                  />
                ))}
              </View>
            </View>
          </>
        )}

        {/* Create Habit */}
        <HabitEditor
          visible={createOpen}
          mode="create"
          onClose={() => setCreateOpen(false)}
          onSave={({ title, category }) => actions.addHabit({ title, category })}
        />

        {/* Edit Habit */}
        <HabitEditor
          visible={Boolean(editingHabit)}
          mode="edit"
          initialTitle={editingHabit?.title ?? ''}
          initialCategory={editingHabit?.category ?? 'HEALTH'}
          onClose={() => setEditingHabit(null)}
          onSave={({ title, category }) => {
            if (editingHabit) actions.updateHabit(editingHabit.id, { title, category });
          }}
        />

        {/* Per-Habit Historical Calendar */}
        <HabitHistoryEditor
          visible={Boolean(historyHabit)}
          habit={historyHabit}
          completedDates={historyHabit ? (s.habitHistory?.[historyHabit.id] ?? []) : []}
          onClose={() => setHistoryHabitId(null)}
          onToggleDate={(habitId, dateStr, nextDone) => actions.toggleHabit(habitId, dateStr, nextDone)}
        />

        {/* Selected Day Check-In Sheet from 30-day Consistency Strip */}
        <Sheet
          visible={Boolean(selectedStripDate)}
          onClose={() => setSelectedStripDate(null)}
          title={selectedStripDate ? `CHECK-INS • ${formatLocalDateShort(selectedStripDate)}` : 'CHECK-INS'}
        >
          {selectedStripDate ? (
            <View style={{ gap: space.sm }}>
              <T v="micro" color={colors.muted}>{selectedStripDate}</T>
              {s.habits.map((h) => {
                const done = (s.habitHistory?.[h.id] ?? []).includes(selectedStripDate);
                return (
                  <Card key={h.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md }}>
                    <Checkbox
                      checked={done}
                      onPress={() => actions.toggleHabit(h.id, selectedStripDate, !done)}
                      label={`${done ? 'Remove' : 'Mark'} ${h.title} for ${selectedStripDate}`}
                    />
                    <View style={{ flex: 1 }}>
                      <T v="body">{h.title}</T>
                      <T v="micro" color={colors.muted}>STREAK {h.streak}D</T>
                    </View>
                  </Card>
                );
              })}
              <Button label="DONE" variant="secondary" onPress={() => setSelectedStripDate(null)} />
            </View>
          ) : null}
        </Sheet>

        {/* Delete Confirmation Sheet (cross-platform mobile + web) */}
        <Sheet visible={Boolean(deletingHabit)} onClose={() => setDeletingHabit(null)} title="REMOVE HABIT">
          {deletingHabit ? (
            <View style={{ gap: space.lg }}>
              <T v="body">
                REMOVE "{deletingHabit.title}"? THIS DELETES THE HABIT AND ITS COMPLETION HISTORY.
              </T>
              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: space.sm }}>
                <Button label="CANCEL" variant="secondary" onPress={() => setDeletingHabit(null)} />
                <Button
                  label="DELETE HABIT"
                  onPress={() => {
                    actions.deleteHabit(deletingHabit.id);
                    setDeletingHabit(null);
                  }}
                />
              </View>
            </View>
          ) : null}
        </Sheet>
      </Screen>

      <FlameCelebration {...flameProps} reducedMotion={s.user.reducedMotion} />
    </View>
  );
}
