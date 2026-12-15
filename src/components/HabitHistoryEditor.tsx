import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { dayKey, formatLocalDateShort, shiftDateKey, weekdayShortFromDate } from '../lib/dates';
import { colors, hit, space } from '../theme';
import { Habit } from '../types/app';
import { Button, Card, Sheet, T } from './ui';

interface HabitHistoryEditorProps {
  visible: boolean;
  habit: Habit | null;
  completedDates: string[];
  onClose: () => void;
  onToggleDate: (habitId: string, dateStr: string, nextDone: boolean) => void;
}

const HISTORY_DAYS = 42; // 6 weeks of calendar cells

export function HabitHistoryEditor({
  visible,
  habit,
  completedDates,
  onClose,
  onToggleDate,
}: HabitHistoryEditorProps) {
  const [weekOffset, setWeekOffset] = useState(0); // 0 = current window ending today; negative = older windows
  const today = dayKey();

  const datesSet = useMemo(() => new Set(completedDates), [completedDates]);

  const windowEnd = useMemo(() => shiftDateKey(today, weekOffset * 14), [today, weekOffset]);
  const cells = useMemo(() => {
    const list: { dateStr: string; dayNum: string; weekday: string; isToday: boolean; isFuture: boolean }[] = [];
    for (let i = HISTORY_DAYS - 1; i >= 0; i -= 1) {
      const dateStr = shiftDateKey(windowEnd, -i);
      const dayNum = dateStr.slice(8, 10);
      list.push({
        dateStr,
        dayNum,
        weekday: weekdayShortFromDate(dateStr),
        isToday: dateStr === today,
        isFuture: dateStr > today,
      });
    }
    return list;
  }, [windowEnd, today]);

  if (!habit) return null;

  const rangeLabel = `${formatLocalDateShort(cells[0].dateStr)} — ${formatLocalDateShort(cells[cells.length - 1].dateStr)}`;

  return (
    <Sheet visible={visible} onClose={onClose} title="HABIT HISTORY">
      <Card style={{ gap: space.xs, padding: space.md }}>
        <T v="bodyLg">{habit.title}</T>
        <View style={{ flexDirection: 'row', gap: space.lg }}>
          <T v="caption" color={colors.rose}>STREAK {habit.streak}D</T>
          <T v="caption" color={colors.muted}>BEST {habit.bestStreak}D</T>
          <T v="caption" color={colors.muted}>TOTAL LOGGED {completedDates.length}</T>
        </View>
      </Card>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Earlier dates"
          onPress={() => setWeekOffset((w) => w - 1)}
          style={({ pressed }) => [
            { width: hit, height: hit, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.hairline },
            pressed && { opacity: 0.6 },
          ]}
        >
          <Ionicons name="chevron-back" size={18} color={colors.silver} />
        </Pressable>
        <T v="caption" color={colors.muted}>{rangeLabel}</T>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="More recent dates"
          disabled={weekOffset >= 0}
          onPress={() => setWeekOffset((w) => Math.min(0, w + 1))}
          style={({ pressed }) => [
            { width: hit, height: hit, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.hairline },
            weekOffset >= 0 && { opacity: 0.35 },
            pressed && { opacity: 0.6 },
          ]}
        >
          <Ionicons name="chevron-forward" size={18} color={colors.silver} />
        </Pressable>
      </View>

      <T v="micro" color={colors.muted}>TAP ANY DATE TO MARK OR REMOVE COMPLETION</T>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
        {cells.map((cell) => {
          const done = datesSet.has(cell.dateStr);
          return (
            <Pressable
              key={cell.dateStr}
              disabled={cell.isFuture}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: done, disabled: cell.isFuture }}
              accessibilityLabel={`${cell.dateStr}, ${done ? 'completed' : 'not completed'}`}
              onPress={() => onToggleDate(habit.id, cell.dateStr, !done)}
              style={({ pressed }) => [
                {
                  width: '13%',
                  flexGrow: 1,
                  minWidth: 42,
                  minHeight: 46,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: 1,
                  borderColor: cell.isToday ? colors.aura : done ? colors.rose : colors.hairline,
                  backgroundColor: done ? colors.plum : colors.void,
                },
                cell.isFuture && { opacity: 0.25 },
                pressed && { opacity: 0.7 },
              ]}
            >
              <T v="micro" color={done ? colors.rose : colors.muted}>{cell.weekday[0]}</T>
              <T v="body" color={done ? colors.silver : colors.muted}>{cell.dayNum}</T>
            </Pressable>
          );
        })}
      </View>

      <Button label="DONE" variant="secondary" onPress={onClose} />
    </Sheet>
  );
}
