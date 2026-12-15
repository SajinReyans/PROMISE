import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { generateUuid } from '../lib/id';
import { colors, hit, space } from '../theme';
import { WorkoutSplitExercise } from '../types/app';
import { Button, Field, Sheet, T } from './ui';

interface ExerciseEditorProps {
  visible: boolean;
  initialExercise?: WorkoutSplitExercise | null;
  onClose: () => void;
  onSave: (exercise: WorkoutSplitExercise) => void;
}

function StepperControl({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  return (
    <View style={{ flex: 1, gap: space.xs }}>
      <T v="micro" color={colors.muted}>{label}</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.void }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Decrease ${label}`}
          disabled={value <= min}
          onPress={() => onChange(Math.max(min, value - 1))}
          style={({ pressed }) => [
            { width: hit, height: hit, alignItems: 'center', justifyContent: 'center' },
            value <= min && { opacity: 0.35 },
            pressed && { opacity: 0.6 },
          ]}
        >
          <Ionicons name="remove" size={18} color={colors.silver} />
        </Pressable>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <T v="title">{value}</T>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Increase ${label}`}
          disabled={value >= max}
          onPress={() => onChange(Math.min(max, value + 1))}
          style={({ pressed }) => [
            { width: hit, height: hit, alignItems: 'center', justifyContent: 'center' },
            value >= max && { opacity: 0.35 },
            pressed && { opacity: 0.6 },
          ]}
        >
          <Ionicons name="add" size={18} color={colors.silver} />
        </Pressable>
      </View>
    </View>
  );
}

export function ExerciseEditor({ visible, initialExercise, onClose, onSave }: ExerciseEditorProps) {
  const [name, setName] = useState('');
  const [targetSets, setTargetSets] = useState(3);
  const [targetReps, setTargetReps] = useState(10);

  useEffect(() => {
    if (visible) {
      setName(initialExercise?.exerciseName ?? '');
      setTargetSets(initialExercise?.targetSets ?? 3);
      setTargetReps(initialExercise?.targetReps ?? 10);
    }
  }, [visible, initialExercise]);

  const valid = name.trim().length > 0;
  const submit = () => {
    if (!valid) return;
    onSave({
      id: initialExercise?.id ?? generateUuid(),
      exerciseName: name.trim().toUpperCase(),
      targetSets,
      targetReps,
      sortOrder: initialExercise?.sortOrder ?? 0,
    });
    onClose();
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={initialExercise ? 'EDIT EXERCISE' : 'ADD EXERCISE'}>
      <Field
        label="EXERCISE NAME"
        value={name}
        onChangeText={setName}
        placeholder="E.G. BENCH PRESS"
        autoCapitalize="characters"
        autoFocus
        returnKeyType="done"
        onSubmitEditing={submit}
      />

      <View style={{ flexDirection: 'row', gap: space.md }}>
        <StepperControl label="TARGET SETS" value={targetSets} min={1} max={50} onChange={setTargetSets} />
        <StepperControl label="TARGET REPS" value={targetReps} min={1} max={500} onChange={setTargetReps} />
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: space.sm }}>
        <Button label="CANCEL" variant="secondary" onPress={onClose} />
        <Button label={initialExercise ? 'SAVE' : 'ADD EXERCISE'} onPress={submit} disabled={!valid} />
      </View>
    </Sheet>
  );
}
