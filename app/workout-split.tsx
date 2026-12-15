import { router } from 'expo-router';
import React from 'react';
import { Screen } from '../src/components/ui';
import { WorkoutSplitBuilder } from '../src/components/WorkoutSplitBuilder';
import { createDefaultSplit } from '../src/services/fitness.service';
import { actions, useStore } from '../src/store';

export default function WorkoutSplitScreen() {
  const s = useStore();
  const split = s.fitness.split && s.fitness.split.length === 7 ? s.fitness.split : createDefaultSplit();

  return (
    <Screen title="CUSTOM WORKOUT SPLIT" back>
      <WorkoutSplitBuilder
        initialSplit={split}
        onSave={(days) => actions.saveWorkoutSplit(days)}
        onDone={() => (router.canGoBack() ? router.back() : router.replace('/fitness'))}
      />
    </Screen>
  );
}
