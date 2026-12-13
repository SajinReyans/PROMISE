import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Button, Card, Checkbox, EmptyState, Screen, Segmented, T } from '../../src/components/ui';
import { actions, Task, useStore } from '../../src/store';
import { colors, hit, space } from '../../src/theme';

type Filter = 'ALL' | 'OPEN' | 'DONE';
const FILTERS: Filter[] = ['ALL', 'OPEN', 'DONE'];

/** Title with a 1.5px strike line that grows from 0 to the full title width when the task is completed. */
function StrikeTitle({ title, completed, reduced }: { title: string; completed: boolean; reduced: boolean }) {
  const progress = useSharedValue(completed ? 1 : 0);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const target = completed ? 1 : 0;
    progress.value = reduced ? target : withTiming(target, { duration: 300 });
  }, [completed, reduced, progress]);

  const lineStyle = useAnimatedStyle(() => ({ width: progress.value * width }));

  return (
    <View style={{ alignSelf: 'flex-start', maxWidth: '100%' }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <T v="body" color={completed ? colors.muted : colors.silver} numberOfLines={1}>{title}</T>
      <Animated.View
        pointerEvents="none"
        style={[{ position: 'absolute', left: 0, top: '50%', height: 1.5, marginTop: -0.75, backgroundColor: colors.muted }, lineStyle]}
      />
    </View>
  );
}

function TaskRow({ task, reduced }: { task: Task; reduced: boolean }) {
  return (
    <Card style={{ padding: space.lg, flexDirection: 'row', alignItems: 'center', gap: space.md }}>
      <Checkbox checked={task.completed} onPress={() => actions.toggleTask(task.id)} label={`${task.completed ? 'Reopen' : 'Complete'} task ${task.title}`} />
      <View style={{ flex: 1, minWidth: 0, gap: space.xs }}>
        <StrikeTitle title={task.title} completed={task.completed} reduced={reduced} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.sm }}>
          <T v="micro" color={colors.muted}>{task.category}</T>
          <T v="micro" color={colors.muted}>•</T>
          <T v="micro" color={task.priority === 'HIGH' ? colors.rose : colors.muted}>{task.priority}</T>
          <T v="micro" color={colors.muted}>•</T>
          <T v="micro" color={colors.muted}>DUE {task.dueTime}</T>
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Delete task ${task.title}`}
        onPress={() => actions.deleteTask(task.id)}
        style={({ pressed }) => [{ width: hit, height: hit, alignItems: 'center', justifyContent: 'center', marginRight: -space.sm }, pressed && { opacity: 0.6 }]}
      >
        <Ionicons name="trash-outline" size={20} color={colors.muted} />
      </Pressable>
    </Card>
  );
}

export default function TasksScreen() {
  const s = useStore();
  const [filter, setFilter] = useState<Filter>('ALL');
  const [systemReduced, setSystemReduced] = useState(false);

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => alive && setSystemReduced(v));
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setSystemReduced);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  const reduced = s.user.reducedMotion || systemReduced;

  const openCount = useMemo(() => s.tasks.filter((t) => !t.completed).length, [s.tasks]);
  const doneCount = s.tasks.length - openCount;

  const visible = useMemo(() => {
    const pick = s.tasks.filter((t) => (filter === 'ALL' ? true : filter === 'OPEN' ? !t.completed : t.completed));
    // Open first, completed after; Array.sort is stable so store order holds within each group.
    return [...pick].sort((a, b) => Number(a.completed) - Number(b.completed));
  }, [s.tasks, filter]);

  const counts: Record<Filter, number> = { ALL: s.tasks.length, OPEN: openCount, DONE: doneCount };
  const labelFor = (f: Filter) => `${f} (${counts[f]})`;
  const labels = FILTERS.map(labelFor);

  return (
    <Screen title="TASK REGISTER">
      <View style={{ gap: space.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md }}>
          <T v="caption" color={colors.muted}>{openCount} OPEN / {doneCount} DONE</T>
          <Button label="+ NEW TASK" small onPress={() => actions.openQuickLog('task')} />
        </View>
        <Segmented options={labels} value={labelFor(filter)} onChange={(l) => setFilter(FILTERS[labels.indexOf(l)])} />
      </View>

      {s.tasks.length === 0 ? (
        <EmptyState title="NO TASKS RECORDED" hint="ADD ONE TO START THE REGISTER." action={{ label: '+ NEW TASK', onPress: () => actions.openQuickLog('task') }} />
      ) : visible.length === 0 ? (
        <EmptyState
          title={filter === 'OPEN' ? 'NOTHING OPEN' : 'NOTHING DONE YET'}
          hint={filter === 'OPEN' ? 'EVERY TASK IS COMPLETE.' : 'COMPLETE A TASK AND IT WILL APPEAR HERE.'}
          action={{ label: 'SHOW ALL', onPress: () => setFilter('ALL') }}
        />
      ) : (
        <View style={{ gap: space.sm }}>
          {visible.map((t) => (
            <TaskRow key={t.id} task={t} reduced={reduced} />
          ))}
        </View>
      )}
    </Screen>
  );
}
