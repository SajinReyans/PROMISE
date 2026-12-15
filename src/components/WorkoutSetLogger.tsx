import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { mondayDayIndex } from '../lib/dates';
import { SPLIT_WEEKDAYS } from '../services/fitness.service';
import { colors, hit, space } from '../theme';
import { WorkoutSet, WorkoutSplitDay, WorkoutSplitExercise } from '../types/app';
import { Button, Card, EmptyState, ProgressBar, Segmented, Sheet, T } from './ui';

const SHORT_DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] as const;
const WEIGHT_PRESETS = [0, 10, 20, 40, 60, 80, 100] as const;

interface SetModalState {
  mode: 'add' | 'edit';
  setId?: string;
  exerciseName: string;
  loadKg: number;
  reps: number;
}

interface WorkoutSetLoggerProps {
  split: WorkoutSplitDay[];
  todaySets: WorkoutSet[];
  allSets: WorkoutSet[];
  onOpenSplitBuilder: () => void;
  onAddSet: (input: { exercise: string; loadKg: number; reps: number }) => void;
  onUpdateSet: (id: string, input: { loadKg: number; reps: number }) => void;
  onDeleteSet: (id: string) => void;
}

function StepGroup({
  label,
  valueText,
  steps,
  onAdjust,
}: {
  label: string;
  valueText: string;
  steps: readonly number[];
  onAdjust: (delta: number) => void;
}) {
  return (
    <View style={{ gap: space.xs }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <T v="micro" color={colors.muted}>{label}</T>
        <T v="h1" color={colors.aura}>{valueText}</T>
      </View>
      <View style={{ flexDirection: 'row', gap: space.xs }}>
        {steps.map((d) => (
          <Pressable
            key={d}
            accessibilityRole="button"
            accessibilityLabel={`${d > 0 ? 'Add' : 'Subtract'} ${Math.abs(d)} ${label.toLowerCase()}`}
            onPress={() => onAdjust(d)}
            style={({ pressed }) => [
              {
                flex: 1,
                minHeight: hit,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 1,
                borderColor: pressed ? colors.rose : colors.hairline,
                backgroundColor: colors.void,
              },
              pressed && { opacity: 0.75 },
            ]}
          >
            <T v="bodyLg">{d > 0 ? `+${d}` : `${d}`}</T>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function WorkoutSetLogger({
  split,
  todaySets,
  allSets,
  onOpenSplitBuilder,
  onAddSet,
  onUpdateSet,
  onDeleteSet,
}: WorkoutSetLoggerProps) {
  const todayDow = mondayDayIndex();
  const [selectedDow, setSelectedDow] = useState(todayDow);
  const [modal, setModal] = useState<SetModalState | null>(null);

  const dayPlan = useMemo(
    () => split.find((d) => d.dayOfWeek === selectedDow) ?? { dayOfWeek: selectedDow, workoutName: '', isRestDay: false, exercises: [] },
    [split, selectedDow],
  );

  const hasAnyConfiguredSplit = useMemo(
    () => split.some((d) => d.isRestDay || d.workoutName.trim().length > 0 || d.exercises.length > 0),
    [split],
  );

  const openAddForExercise = (ex: WorkoutSplitExercise) => {
    const prevSame =
      todaySets.find((s) => s.exercise === ex.exerciseName) ??
      allSets.find((s) => s.exercise === ex.exerciseName);
    setModal({
      mode: 'add',
      exerciseName: ex.exerciseName,
      loadKg: prevSame ? prevSame.loadKg : 20,
      reps: prevSame ? prevSame.reps : ex.targetReps,
    });
  };

  const openEditSet = (st: WorkoutSet) => {
    setModal({
      mode: 'edit',
      setId: st.id,
      exerciseName: st.exercise,
      loadKg: st.loadKg,
      reps: st.reps,
    });
  };

  const submitModal = () => {
    if (!modal) return;
    if (modal.mode === 'add') {
      onAddSet({ exercise: modal.exerciseName, loadKg: modal.loadKg, reps: modal.reps });
    } else if (modal.setId) {
      onUpdateSet(modal.setId, { loadKg: modal.loadKg, reps: modal.reps });
    }
    setModal(null);
  };

  return (
    <View style={{ gap: space.md }}>
      <Segmented
        options={SHORT_DAYS}
        value={SHORT_DAYS[selectedDow]}
        onChange={(label) => setSelectedDow(SHORT_DAYS.indexOf(label))}
      />

      {!hasAnyConfiguredSplit ? (
        <EmptyState
          title="NO CUSTOM SPLIT SET"
          hint="CONFIGURE YOUR 7-DAY WORKOUT SPLIT TO LOG PLANNED EXERCISES WITH ONE TAP."
          action={{ label: 'SET CUSTOM SPLIT', onPress: onOpenSplitBuilder }}
        />
      ) : dayPlan.isRestDay ? (
        <Card style={{ gap: space.sm }}>
          <T v="micro" color={colors.muted}>{SPLIT_WEEKDAYS[dayPlan.dayOfWeek]}</T>
          <T v="title" color={colors.muted}>REST & RECOVERY DAY</T>
          <T v="caption" color={colors.muted}>RECOVER AND HYDRATE. YOU CAN STILL LOG EXTRA SETS IF NEEDED.</T>
        </Card>
      ) : dayPlan.exercises.length === 0 ? (
        <EmptyState
          title={`${SPLIT_WEEKDAYS[dayPlan.dayOfWeek]} HAS NO EXERCISES`}
          hint={dayPlan.workoutName ? `${dayPlan.workoutName} — ADD EXERCISES IN YOUR CUSTOM SPLIT.` : 'EDIT YOUR SPLIT TO ADD EXERCISES FOR THIS DAY.'}
          action={{ label: 'EDIT SPLIT', onPress: onOpenSplitBuilder }}
        />
      ) : (
        <View style={{ gap: space.md }}>
          <Card style={{ padding: space.md, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View>
              <T v="micro" color={colors.muted}>{SPLIT_WEEKDAYS[dayPlan.dayOfWeek]}</T>
              <T v="title">{dayPlan.workoutName || 'PLANNED WORKOUT'}</T>
            </View>
            <Button label="EDIT SPLIT" variant="secondary" small onPress={onOpenSplitBuilder} />
          </Card>

          {dayPlan.exercises.map((ex) => {
            // Today's sets in chronological logging order (oldest first -> Set 1, Set 2, ...)
            const completed = todaySets
              .filter((s) => s.exercise === ex.exerciseName)
              .slice()
              .reverse();
            const ratio = ex.targetSets > 0 ? Math.min(1, completed.length / ex.targetSets) : 0;

            return (
              <Card key={ex.id} style={{ gap: space.md, padding: space.lg }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.md }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T v="bodyLg">{ex.exerciseName}</T>
                    <T v="caption" color={colors.muted}>
                      {`TARGET: ${ex.targetSets} SET${ex.targetSets === 1 ? '' : 'S'} × ${ex.targetReps} REPS`}
                    </T>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Add set for ${ex.exerciseName}`}
                    onPress={() => openAddForExercise(ex)}
                    style={({ pressed }) => [
                      {
                        minHeight: hit,
                        paddingHorizontal: space.md,
                        backgroundColor: colors.magenta,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: space.xs,
                      },
                      pressed && { opacity: 0.85 },
                    ]}
                  >
                    <Ionicons name="add" size={18} color={colors.silver} />
                    <T v="caption" color={colors.silver}>ADD SET</T>
                  </Pressable>
                </View>

                <View style={{ gap: space.xs }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <T v="micro" color={colors.muted}>PROGRESS</T>
                    <T v="micro" color={completed.length >= ex.targetSets ? colors.rose : colors.aura}>
                      {`${completed.length} / ${ex.targetSets} SETS`}
                    </T>
                  </View>
                  <ProgressBar value={ratio} height={5} />
                </View>

                {completed.length > 0 ? (
                  <View style={{ gap: space.xs }}>
                    {completed.map((st, idx) => (
                      <View
                        key={st.id}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          borderWidth: 1,
                          borderColor: colors.hairline,
                          backgroundColor: colors.void,
                          paddingHorizontal: space.md,
                          paddingVertical: space.xs,
                        }}
                      >
                        <T v="body">{`SET ${idx + 1}: ${st.reps} REPS – ${st.loadKg} KG`}</T>
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Edit set ${idx + 1} of ${ex.exerciseName}`}
                            onPress={() => openEditSet(st)}
                            style={({ pressed }) => [{ width: 38, height: hit, alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.6 }]}
                          >
                            <Ionicons name="create-outline" size={18} color={colors.silver} />
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Delete set ${idx + 1} of ${ex.exerciseName}`}
                            onPress={() => onDeleteSet(st.id)}
                            style={({ pressed }) => [{ width: 38, height: hit, alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.6 }]}
                          >
                            <Ionicons name="trash-outline" size={18} color={colors.muted} />
                          </Pressable>
                        </View>
                      </View>
                    ))}
                  </View>
                ) : (
                  <T v="micro" color={colors.muted}>NO SETS LOGGED TODAY YET</T>
                )}
              </Card>
            );
          })}
        </View>
      )}

      {/* Stepper Set Logger / Editor Sheet */}
      <Sheet
        visible={Boolean(modal)}
        onClose={() => setModal(null)}
        title={modal ? `${modal.mode === 'add' ? 'LOG SET' : 'EDIT SET'} • ${modal.exerciseName}` : 'LOG SET'}
      >
        {modal ? (
          <View style={{ gap: space.lg }}>
            <StepGroup
              label="WEIGHT (KG)"
              valueText={`${modal.loadKg} KG`}
              steps={[-5, -2.5, 2.5, 5]}
              onAdjust={(d) => setModal((m) => (m ? { ...m, loadKg: Math.max(0, Math.round((m.loadKg + d) * 10) / 10) } : m))}
            />

            <View style={{ gap: space.xs }}>
              <T v="micro" color={colors.muted}>QUICK WEIGHT PRESETS</T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
                {WEIGHT_PRESETS.map((w) => {
                  const active = modal.loadKg === w;
                  return (
                    <Pressable
                      key={w}
                      accessibilityRole="button"
                      onPress={() => setModal((m) => (m ? { ...m, loadKg: w } : m))}
                      style={{
                        minHeight: 36,
                        paddingHorizontal: space.md,
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderWidth: 1,
                        borderColor: active ? colors.rose : colors.hairline,
                        backgroundColor: active ? colors.plum : colors.void,
                      }}
                    >
                      <T v="caption" color={active ? colors.silver : colors.muted}>{`${w} KG`}</T>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <StepGroup
              label="REPETITIONS"
              valueText={`${modal.reps} REPS`}
              steps={[-5, -1, 1, 5]}
              onAdjust={(d) => setModal((m) => (m ? { ...m, reps: Math.max(1, m.reps + d) } : m))}
            />

            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: space.sm }}>
              <Button label="CANCEL" variant="secondary" onPress={() => setModal(null)} />
              <Button label={modal.mode === 'add' ? 'SAVE SET' : 'UPDATE SET'} onPress={submitModal} />
            </View>
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}
