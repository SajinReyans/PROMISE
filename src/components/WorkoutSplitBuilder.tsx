import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { countPlannedSplitSessions, createDefaultSplit, SPLIT_WEEKDAYS } from '../services/fitness.service';
import { colors, space } from '../theme';
import { WorkoutSplitDay } from '../types/app';
import { Button, Segmented, T } from './ui';
import { WorkoutDayEditor } from './WorkoutDayEditor';

const SHORT_DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] as const;

interface WorkoutSplitBuilderProps {
  initialSplit: WorkoutSplitDay[];
  onSave: (days: WorkoutSplitDay[]) => void;
  onDone?: () => void;
}

export function WorkoutSplitBuilder({ initialSplit, onSave, onDone }: WorkoutSplitBuilderProps) {
  const [days, setDays] = useState<WorkoutSplitDay[]>(() =>
    initialSplit.length === 7 ? JSON.parse(JSON.stringify(initialSplit)) : createDefaultSplit(),
  );
  const [selectedDay, setSelectedDay] = useState<number>(0);

  useEffect(() => {
    if (initialSplit.length === 7) {
      setDays(JSON.parse(JSON.stringify(initialSplit)));
    }
  }, [initialSplit]);

  const activeDay = days.find((d) => d.dayOfWeek === selectedDay) ?? days[0];
  const plannedSessions = countPlannedSplitSessions(days);

  const updateDay = (updated: WorkoutSplitDay) => {
    setDays((prev) => prev.map((d) => (d.dayOfWeek === updated.dayOfWeek ? updated : d)));
  };

  const handleSave = () => {
    onSave(days);
    onDone?.();
  };

  return (
    <View style={{ gap: space.lg }}>
      <View style={{ gap: space.xs }}>
        <T v="micro" color={colors.muted}>SELECT DAY TO CONFIGURE</T>
        <Segmented
          options={SHORT_DAYS}
          value={SHORT_DAYS[selectedDay]}
          onChange={(label) => setSelectedDay(SHORT_DAYS.indexOf(label))}
        />
      </View>

      <WorkoutDayEditor day={activeDay} onChange={updateDay} />

      <View style={{ gap: space.xs }}>
        <T v="micro" color={colors.muted}>
          {`WEEKLY OVERVIEW — ${plannedSessions} PLANNED SESSION${plannedSessions === 1 ? '' : 'S'}/WEEK`}
        </T>
        <View style={{ borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.charcoal }}>
          {days.map((d, idx) => (
            <View
              key={d.dayOfWeek}
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingHorizontal: space.md,
                paddingVertical: space.sm,
                borderTopWidth: idx > 0 ? 1 : 0,
                borderTopColor: colors.hairline,
                backgroundColor: d.dayOfWeek === selectedDay ? colors.plum : 'transparent',
              }}
            >
              <T v="caption" color={d.dayOfWeek === selectedDay ? colors.silver : colors.muted}>
                {SPLIT_WEEKDAYS[d.dayOfWeek]}
              </T>
              <T v="caption" color={d.isRestDay ? colors.muted : colors.aura}>
                {d.isRestDay
                  ? 'REST DAY'
                  : d.workoutName
                    ? `${d.workoutName} (${d.exercises.length})`
                    : `${d.exercises.length} EXERCISES`}
              </T>
            </View>
          ))}
        </View>
      </View>

      <Button label="SAVE CUSTOM SPLIT" onPress={handleSave} />
    </View>
  );
}
