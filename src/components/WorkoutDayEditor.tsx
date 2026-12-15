import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Platform, Pressable, Switch, View } from 'react-native';
import { SPLIT_WEEKDAYS } from '../services/fitness.service';
import { colors, hit, space } from '../theme';
import { WorkoutSplitDay, WorkoutSplitExercise } from '../types/app';
import { ExerciseEditor } from './ExerciseEditor';
import { Button, Card, Divider, Field, T } from './ui';

const webThumb = Platform.OS === 'web' ? { activeThumbColor: colors.silver } : {};

interface WorkoutDayEditorProps {
  day: WorkoutSplitDay;
  onChange: (updated: WorkoutSplitDay) => void;
}

export function WorkoutDayEditor({ day, onChange }: WorkoutDayEditorProps) {
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingEx, setEditingEx] = useState<WorkoutSplitExercise | null>(null);

  const dayLabel = SPLIT_WEEKDAYS[day.dayOfWeek] ?? 'DAY';

  const setRestDay = (isRestDay: boolean) => {
    onChange({
      ...day,
      isRestDay,
      workoutName: isRestDay ? '' : day.workoutName,
    });
  };

  const upsertExercise = (ex: WorkoutSplitExercise) => {
    const exists = day.exercises.some((x) => x.id === ex.id);
    const nextExercises = exists
      ? day.exercises.map((x) => (x.id === ex.id ? ex : x))
      : [...day.exercises, { ...ex, sortOrder: day.exercises.length }];
    onChange({
      ...day,
      isRestDay: false,
      exercises: nextExercises.map((item, idx) => ({ ...item, sortOrder: idx })),
    });
  };

  const removeExercise = (id: string) => {
    onChange({
      ...day,
      exercises: day.exercises
        .filter((x) => x.id !== id)
        .map((item, idx) => ({ ...item, sortOrder: idx })),
    });
  };

  const moveExercise = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= day.exercises.length) return;
    const copy = [...day.exercises];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    onChange({
      ...day,
      exercises: copy.map((item, idx) => ({ ...item, sortOrder: idx })),
    });
  };

  return (
    <Card style={{ gap: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md }}>
        <View style={{ flex: 1 }}>
          <T v="title" color={day.isRestDay ? colors.muted : colors.silver}>{dayLabel}</T>
          <T v="micro" color={day.isRestDay ? colors.muted : colors.aura}>
            {day.isRestDay
              ? 'REST & RECOVERY DAY'
              : day.exercises.length > 0
                ? `${day.exercises.length} EXERCISE${day.exercises.length === 1 ? '' : 'S'}`
                : 'NO EXERCISES CONFIGURED'}
          </T>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <T v="micro" color={colors.muted}>REST DAY</T>
          <Switch
            value={day.isRestDay}
            onValueChange={setRestDay}
            accessibilityLabel={`${dayLabel} rest day`}
            trackColor={{ false: colors.hairline, true: colors.magenta }}
            thumbColor={colors.silver}
            ios_backgroundColor={colors.hairline}
            {...webThumb}
          />
        </View>
      </View>

      {!day.isRestDay ? (
        <>
          <Field
            label="WORKOUT NAME"
            value={day.workoutName}
            onChangeText={(v) => onChange({ ...day, workoutName: v.toUpperCase() })}
            placeholder="E.G. PUSH DAY / UPPER BODY"
            autoCapitalize="characters"
          />

          {day.exercises.length > 0 ? (
            <View style={{ gap: space.xs }}>
              {day.exercises.map((ex, idx) => (
                <View
                  key={ex.id}
                  style={{
                    borderWidth: 1,
                    borderColor: colors.hairline,
                    backgroundColor: colors.void,
                    padding: space.md,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: space.sm,
                  }}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <T v="body">{ex.exerciseName}</T>
                    <T v="micro" color={colors.aura}>{`${ex.targetSets} SETS × ${ex.targetReps} REPS`}</T>
                  </View>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Move ${ex.exerciseName} up`}
                    disabled={idx === 0}
                    onPress={() => moveExercise(idx, -1)}
                    style={({ pressed }) => [
                      { width: 34, height: hit, alignItems: 'center', justifyContent: 'center' },
                      idx === 0 && { opacity: 0.25 },
                      pressed && { opacity: 0.6 },
                    ]}
                  >
                    <Ionicons name="chevron-up" size={18} color={colors.muted} />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Move ${ex.exerciseName} down`}
                    disabled={idx === day.exercises.length - 1}
                    onPress={() => moveExercise(idx, 1)}
                    style={({ pressed }) => [
                      { width: 34, height: hit, alignItems: 'center', justifyContent: 'center' },
                      idx === day.exercises.length - 1 && { opacity: 0.25 },
                      pressed && { opacity: 0.6 },
                    ]}
                  >
                    <Ionicons name="chevron-down" size={18} color={colors.muted} />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Edit ${ex.exerciseName}`}
                    onPress={() => { setEditingEx(ex); setEditorOpen(true); }}
                    style={({ pressed }) => [{ width: 36, height: hit, alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.6 }]}
                  >
                    <Ionicons name="create-outline" size={18} color={colors.silver} />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${ex.exerciseName}`}
                    onPress={() => removeExercise(ex.id)}
                    style={({ pressed }) => [{ width: 36, height: hit, alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.6 }]}
                  >
                    <Ionicons name="trash-outline" size={18} color={colors.muted} />
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}

          <Divider />
          <Button
            label="+ ADD EXERCISE"
            variant="secondary"
            small
            onPress={() => { setEditingEx(null); setEditorOpen(true); }}
          />
        </>
      ) : null}

      <ExerciseEditor
        visible={editorOpen}
        initialExercise={editingEx}
        onClose={() => { setEditorOpen(false); setEditingEx(null); }}
        onSave={upsertExercise}
      />
    </Card>
  );
}
