import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { colors, space } from '../theme';
import { Button, Field, Segmented, Sheet, T } from './ui';

export const HABIT_CATEGORIES = ['HEALTH', 'FITNESS', 'RECOVERY', 'DISCIPLINE', 'FOCUS'] as const;

interface HabitEditorProps {
  visible: boolean;
  initialTitle?: string;
  initialCategory?: string;
  mode: 'create' | 'edit';
  onClose: () => void;
  onSave: (input: { title: string; category: string }) => void;
}

export function HabitEditor({
  visible,
  initialTitle = '',
  initialCategory = 'HEALTH',
  mode,
  onClose,
  onSave,
}: HabitEditorProps) {
  const [title, setTitle] = useState(initialTitle);
  const [category, setCategory] = useState<string>(initialCategory || 'HEALTH');

  useEffect(() => {
    if (visible) {
      setTitle(initialTitle);
      setCategory(initialCategory || 'HEALTH');
    }
  }, [visible, initialTitle, initialCategory]);

  const valid = title.trim().length > 0;
  const submit = () => {
    if (!valid) return;
    onSave({ title: title.trim().toUpperCase(), category });
    onClose();
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={mode === 'create' ? 'NEW HABIT' : 'EDIT HABIT'}>
      <Field
        label="TITLE"
        value={title}
        onChangeText={setTitle}
        placeholder="E.G. 10-MIN WALK AFTER LUNCH"
        autoCapitalize="characters"
        returnKeyType="done"
        onSubmitEditing={submit}
        accessibilityLabel="Habit title"
        autoFocus
      />
      <View style={{ gap: space.xs }}>
        <T v="micro" color={colors.muted}>CATEGORY</T>
        <Segmented
          options={HABIT_CATEGORIES}
          value={(HABIT_CATEGORIES.includes(category as (typeof HABIT_CATEGORIES)[number]) ? category : 'HEALTH') as (typeof HABIT_CATEGORIES)[number]}
          onChange={setCategory}
        />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: space.sm }}>
        <Button label="CANCEL" variant="secondary" onPress={onClose} />
        <Button label={mode === 'create' ? 'ADD HABIT' : 'SAVE CHANGES'} onPress={submit} disabled={!valid} />
      </View>
    </Sheet>
  );
}
