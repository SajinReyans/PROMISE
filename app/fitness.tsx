import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { FitnessProgressCharts } from '../src/components/FitnessProgressCharts';
import { Button, Card, EmptyState, Field, ProgressBar, Screen, SectionHeader, Sheet, Stat, T } from '../src/components/ui';
import { WorkoutSetLogger } from '../src/components/WorkoutSetLogger';
import { mondayDayIndex } from '../src/lib/dates';
import { createDefaultSplit } from '../src/services/fitness.service';
import { actions, useStore } from '../src/store';
import { colors, hit, space } from '../src/theme';

export default function FitnessScreen() {
  const s = useStore();
  const f = s.fitness;
  const split = f.split && f.split.length === 7 ? f.split : createDefaultSplit();
  const allSets = f.allSets ?? f.sets;
  const todaySplit = split.find((d) => d.dayOfWeek === mondayDayIndex());

  const progress = f.weekGoal > 0 ? Math.min(1, f.weekSessions / f.weekGoal) : 0;
  const [planOpen, setPlanOpen] = useState(false);
  const [plan, setPlan] = useState('');

  const savePlan = () => {
    if (!plan.trim()) return;
    actions.setNextSession(plan);
    setPlanOpen(false);
  };
  const openPlan = () => {
    setPlan(f.nextSession);
    setPlanOpen(true);
  };
  const logSet = () => actions.openQuickLog('set');

  const headlineSession =
    f.nextSession ||
    (todaySplit?.isRestDay ? 'REST DAY (SPLIT)' : todaySplit?.workoutName ? `${todaySplit.workoutName} (TODAY)` : '');

  return (
    <Screen title="STRENGTH & RECOVERY" back>
      <Card style={{ gap: space.lg }}>
        <T v="micro" color={colors.muted}>UPCOMING SESSION</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md }}>
          <View style={{ flex: 1 }}>
            <T v="h1" color={headlineSession ? colors.silver : colors.muted}>{headlineSession || 'NO SESSION PLANNED'}</T>
          </View>
          <Button label={f.nextSession ? 'EDIT' : 'PLAN'} variant="secondary" small onPress={openPlan} />
        </View>
        <View style={{ flexDirection: 'row', gap: space.xxl }}>
          <Stat label="THIS WEEK" value={f.weekGoal > 0 ? `${f.weekSessions} OF ${f.weekGoal}` : `${f.weekSessions}`} unit="SESSIONS" />
          <View style={{ flex: 1 }}>
            <Stat label="LAST WORKOUT" value={f.lastWorkout || '-'} />
          </View>
        </View>
        <ProgressBar value={progress} />
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <View style={{ flex: 1 }}>
            <Button label="LOG SET" onPress={logSet} />
          </View>
          <View style={{ flex: 1 }}>
            <Button label="SET CUSTOM SPLIT" variant="secondary" onPress={() => router.push('/workout-split')} />
          </View>
        </View>
      </Card>

      <View>
        <SectionHeader
          label="CUSTOM WORKOUT SPLIT & LOGGER"
          action={{ label: 'SET CUSTOM SPLIT', onPress: () => router.push('/workout-split') }}
        />
        <WorkoutSetLogger
          split={split}
          todaySets={f.sets}
          allSets={allSets}
          onOpenSplitBuilder={() => router.push('/workout-split')}
          onAddSet={(input) => actions.logSet(input)}
          onUpdateSet={(id, input) => actions.updateSet(id, input)}
          onDeleteSet={(id) => actions.deleteSet(id)}
        />
      </View>

      <View>
        <SectionHeader label="RECENT PROGRESSION & PERSONAL RECORDS" />
        <View style={{ gap: space.sm }}>
          {f.recentExercises.length === 0 ? (
            <EmptyState title="NO LIFTS TRACKED" hint="Log a set to start your progression." action={{ label: 'LOG SET', onPress: logSet }} />
          ) : (
            f.recentExercises.map((ex) => (
              <Card key={ex.name} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.md, padding: space.lg }}>
                <View style={{ flex: 1 }}>
                  <T v="bodyLg">{ex.name}</T>
                  <T v="caption" color={colors.muted}>{`LAST: ${ex.topWeight} (${ex.sets})`}</T>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <T v="micro" color={colors.muted}>ALL-TIME PR</T>
                  <T v="title" color={colors.aura}>{ex.pr}</T>
                </View>
              </Card>
            ))
          )}
        </View>
      </View>

      <View>
        <SectionHeader label="LOGGED TODAY" action={f.sets.length > 0 ? { label: '+ LOG SET', onPress: logSet } : undefined} />
        <View style={{ gap: space.sm }}>
          {f.sets.length === 0 ? (
            <EmptyState title="NO SETS LOGGED TODAY" hint="Your sets appear here as you log them." action={{ label: 'LOG SET', onPress: logSet }} />
          ) : (
            f.sets.map((st) => (
              <Card key={st.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.md, padding: space.lg }}>
                <View style={{ flex: 1 }}>
                  <T v="bodyLg">{st.exercise}</T>
                  <T v="caption" color={colors.muted}>{st.time}</T>
                </View>
                <T v="title" color={colors.aura}>{`${st.loadKg} KG x ${st.reps}`}</T>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Delete set ${st.exercise}`}
                  onPress={() => actions.deleteSet(st.id)}
                  style={({ pressed }) => [{ width: hit, height: hit, alignItems: 'center', justifyContent: 'center', marginRight: -space.sm }, pressed && { opacity: 0.6 }]}
                >
                  <Ionicons name="trash-outline" size={18} color={colors.muted} />
                </Pressable>
              </Card>
            ))
          )}
        </View>
      </View>

      <View>
        <SectionHeader label="FITNESS ANALYTICS & GRAPHS" />
        <FitnessProgressCharts allSets={allSets} weekGoal={f.weekGoal} />
      </View>

      <Sheet visible={planOpen} onClose={() => setPlanOpen(false)} title="PLAN SESSION">
        <Field label="NEXT SESSION" value={plan} onChangeText={setPlan} placeholder="E.G. UPPER BODY PUSH" autoCapitalize="characters" returnKeyType="done" onSubmitEditing={savePlan} autoFocus />
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: space.sm }}>
          <Button label="CANCEL" variant="secondary" onPress={() => setPlanOpen(false)} />
          <Button label="SAVE" onPress={savePlan} disabled={!plan.trim()} />
        </View>
      </Sheet>
    </Screen>
  );
}
