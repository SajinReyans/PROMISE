import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Button, Card, Checkbox, Divider, EmptyState, ProgressBar, Ring, Screen, SectionHeader, T } from '../../src/components/ui';
import { actions, completionRate, formatMoney, formatNumber, ModuleKey, useStore } from '../../src/store';
import { colors, hit, space } from '../../src/theme';

const pct = (n: number, d: number) => (d > 0 ? Math.max(0, Math.min(100, Math.round((n / d) * 100))) : 0);

/** Card header: label above, figure below. Stacked because half-width cards are too narrow for one line. */
function CardHead({ label, figure, figureColor = colors.muted }: { label: string; figure?: string; figureColor?: string }) {
  return (
    <View style={{ gap: 2, marginBottom: space.sm }}>
      <T v="micro" color={colors.muted}>{label}</T>
      {figure ? <T v="caption" color={figureColor}>{figure}</T> : null}
    </View>
  );
}

function ChipButton({ label, onPress, a11y }: { label: string; onPress: () => void; a11y: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      onPress={onPress}
      style={({ pressed }) => [styles.chipBtn, pressed && { borderColor: colors.rose, opacity: 0.85 }]}
    >
      <T v="body">{label}</T>
    </Pressable>
  );
}

function Pair({ items, wide }: { items: ReactNode[]; wide: boolean }) {
  if (items.length === 0) return null;
  if (items.length === 1 || !wide) return <View style={{ gap: space.lg }}>{items}</View>;
  return (
    <View style={{ flexDirection: 'row', gap: space.lg }}>
      {items.map((n, i) => (
        <View key={i} style={{ flex: 1 }}>{n}</View>
      ))}
    </View>
  );
}

export default function HomeScreen() {
  const s = useStore();
  const { width } = useWindowDimensions();
  const wide = width >= 360;
  const on = s.user.activeModules;

  const rate = completionRate(s);
  const score = Math.round(rate * 100);
  const tasksDone = s.tasks.filter((t) => t.completed).length;
  const tasksOpen = s.tasks.length - tasksDone;
  const habitsDone = s.habits.filter((h) => h.doneToday).length;
  const habitsOpen = s.habits.length - habitsDone;
  const waterPct = pct(s.water.currentMl, s.water.goalMl);
  const { fitness, expenses, books } = s;
  const book = books.currentlyReading;
  const bookPct = book ? pct(book.currentPage, book.totalPages) : 0;
  const cur = s.user.currency;
  const hasBudget = expenses.monthBudget > 0;
  const firstRun = s.tasks.length + s.habits.length === 0;
  const spendPct = pct(expenses.monthSpent, expenses.monthBudget);
  const topExercise = fitness.recentExercises[0];

  const summary =
    s.tasks.length + s.habits.length === 0
      ? 'NOTHING PLANNED YET. ADD A TASK OR HABIT TO START.'
      : tasksOpen + habitsOpen === 0
        ? 'ALL PRIMARY PROMISES FULFILLED FOR TODAY. MAINTAIN QUIET DISCIPLINE.'
        : `${tasksOpen} TASK${tasksOpen === 1 ? '' : 'S'} AND ${habitsOpen} HABIT${habitsOpen === 1 ? '' : 'S'} PENDING.`;

  const segments: { label: string; value: string }[] = [];
  if (on.tasks) segments.push({ label: 'TASKS', value: `${tasksDone}/${s.tasks.length}` });
  if (on.habits) segments.push({ label: 'HABITS', value: `${habitsDone}/${s.habits.length}` });
  if (on.water) segments.push({ label: 'WATER', value: `${formatNumber(s.water.currentMl)} ML` });
  if (on.sleep) segments.push({ label: 'SLEEP', value: s.sleep.lastNightDuration || '-' });

  const vitals: ReactNode[] = [];
  if (on.water) {
    vitals.push(
      <Card key="water" style={styles.compact}>
        <CardHead label="HYDRATION STATUS" figure={`${waterPct}% OF TARGET`} figureColor={colors.rose} />
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm, marginBottom: space.md, flexWrap: 'wrap' }}>
          <T v="h1">{formatNumber(s.water.currentMl)}</T>
          <T v="caption" color={colors.muted}>/ {formatNumber(s.water.goalMl)} ML</T>
        </View>
        <ProgressBar value={waterPct / 100} height={6} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.md }}>
          <ChipButton label="+100" a11y="Add 100 millilitres of water" onPress={() => actions.logWater(100)} />
          <ChipButton label="+250" a11y="Add 250 millilitres of water" onPress={() => actions.logWater(250)} />
          <ChipButton label="+500" a11y="Add 500 millilitres of water" onPress={() => actions.logWater(500)} />
          <ChipButton label="LOG" a11y="Open water log" onPress={() => router.push('/water')} />
        </View>
      </Card>,
    );
  }
  if (on.fitness) {
    const fitnessCadence =
      fitness.weekGoal > 0
        ? `${fitness.weekSessions}/${fitness.weekGoal} THIS WEEK`
        : fitness.weekSessions > 0
          ? `${fitness.weekSessions} THIS WEEK`
          : 'NO SPLIT SET';
    vitals.push(
      <Card key="fitness" style={styles.compact} onPress={() => router.push('/fitness')} accessibilityLabel="Training cadence. Open fitness log">
        <CardHead label="TRAINING CADENCE" figure={fitnessCadence} figureColor={colors.aura} />
        <T v="bodyLg" numberOfLines={2} color={fitness.nextSession ? colors.silver : colors.muted}>{fitness.nextSession || 'NO SESSION PLANNED'}</T>
        {fitness.lastWorkout ? <T v="caption" color={colors.muted} style={{ marginTop: space.xs }}>PREVIOUS: {fitness.lastWorkout}</T> : null}
        <View style={{ flexGrow: 1 }} />
        <View style={styles.cardFoot}>
          {topExercise ? <T v="micro" color={colors.muted} numberOfLines={2}>TOP SET: {topExercise.name} {topExercise.topWeight}</T> : null}
          <T v="micro" color={colors.rose}>OPEN LOG</T>
        </View>
      </Card>,
    );
  }

  const ledger: ReactNode[] = [];
  if (on.expenses) {
    ledger.push(
      <Card key="spend" style={styles.compact} onPress={() => router.push('/expenses')} accessibilityLabel="Monthly spending. Open expenses">
        {hasBudget ? (
          <>
            <CardHead label="MONTHLY ALLOCATION" figure={`${formatMoney(expenses.monthSpent, cur)} / ${formatMoney(expenses.monthBudget, cur)}`} />
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm, marginBottom: space.md, flexWrap: 'wrap' }}>
              <T v="title">{formatMoney(expenses.monthBudget - expenses.monthSpent, cur)}</T>
              <T v="micro" color={colors.muted}>REMAINING</T>
            </View>
            <ProgressBar value={spendPct / 100} color={colors.magenta} height={6} />
          </>
        ) : (
          <>
            <CardHead label="SPENT THIS MONTH" />
            <T v="title">{formatMoney(expenses.monthSpent, cur)}</T>
            <T v="micro" color={colors.rose} style={{ marginTop: space.sm }}>SET A BUDGET</T>
          </>
        )}
      </Card>,
    );
  }
  if (on.books) {
    ledger.push(
      <Card key="book" style={styles.compact} onPress={() => router.push('/books')} accessibilityLabel={book ? `Reading ${book.title}. Open books` : 'No book started. Open books'}>
        {book ? (
          <>
            <CardHead label="CURRENT VOLUME" figure={`${bookPct}%`} figureColor={colors.aura} />
            <T v="bodyLg" numberOfLines={2}>{book.title}</T>
            <T v="caption" color={colors.muted} style={{ marginTop: space.xs }}>PAGE {book.currentPage} OF {book.totalPages} / {book.author}</T>
          </>
        ) : (
          <>
            <CardHead label="CURRENT VOLUME" />
            <T v="bodyLg" color={colors.muted}>NO BOOK STARTED</T>
            <T v="micro" color={colors.rose} style={{ marginTop: space.sm }}>OPEN BOOKS</T>
          </>
        )}
      </Card>,
    );
  }

  const fitnessModuleNote =
    fitness.weekGoal > 0
      ? `${fitness.weekSessions}/${fitness.weekGoal} THIS WEEK`
      : fitness.weekSessions > 0
        ? `${fitness.weekSessions} THIS WEEK`
        : 'NO SPLIT SET';

  const modules: { key: ModuleKey; label: string; route: '/fitness' | '/expenses' | '/books' | '/water' | '/sleep'; note: string }[] = [
    { key: 'fitness', label: 'FITNESS', route: '/fitness', note: fitnessModuleNote },
    { key: 'expenses', label: 'EXPENSES', route: '/expenses', note: hasBudget ? `${formatMoney(expenses.monthBudget - expenses.monthSpent, cur)} LEFT` : 'SET A BUDGET' },
    { key: 'books', label: 'BOOKS', route: '/books', note: book ? `${bookPct}% OF ${book.title}` : 'NO BOOK STARTED' },
    { key: 'water', label: 'WATER', route: '/water', note: `${waterPct}% OF TARGET` },
    { key: 'sleep', label: 'SLEEP', route: '/sleep', note: s.sleep.lastNightDuration || 'NOT LOGGED' },
  ];
  const activeModules = modules.filter((m) => on[m.key]);

  return (
    <Screen title="TODAY'S PROMISE">
      {/* Hero: daily progress */}
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md }}>
          <View style={{ flex: 1 }}>
            <T v="micro" color={colors.muted}>CUMULATIVE CONSISTENCY</T>
            <T v="hero" style={{ marginTop: space.xs }}>{score}%</T>
            <T v="micro" color={colors.rose}>{firstRun ? 'ADD A TASK OR HABIT TO START' : "TODAY'S SCORE"}</T>
          </View>
          <Ring value={rate} size={104} stroke={6}>
            <T v="title" color={colors.aura}>{score}%</T>
            <T v="micro" color={colors.muted}>PROMISED</T>
          </Ring>
        </View>
        <T v="body" color={colors.muted} style={{ marginTop: space.md }}>{summary}</T>
        {firstRun ? (
          <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.md }}>
            <View style={{ flex: 1 }}><Button label="+ TASK" onPress={() => actions.openQuickLog('task')} /></View>
            <View style={{ flex: 1 }}><Button label="+ HABIT" variant="secondary" onPress={() => router.push('/habits')} /></View>
          </View>
        ) : null}
        {segments.length > 0 ? (
          <View style={styles.segments}>
            {segments.map((g) => (
              <View key={g.label} style={{ flex: 1 }}>
                <T v="micro" color={colors.muted}>{g.label}</T>
                <T v="body" numberOfLines={1}>{g.value}</T>
              </View>
            ))}
          </View>
        ) : null}
      </Card>

      {on.tasks ? (
        <View>
          <SectionHeader label="ACTIVE TASKS" action={{ label: `VIEW ALL (${s.tasks.length})`, onPress: () => router.push('/tasks') }} />
          {s.tasks.length === 0 ? (
            <EmptyState title="NO TASKS YET" hint="Record one promise to start the day." action={{ label: '+ NEW TASK', onPress: () => actions.openQuickLog('task') }} />
          ) : (
            <View style={{ gap: space.xs }}>
              {s.tasks.slice(0, 3).map((t) => (
                <View key={t.id} style={[styles.row, t.completed && { opacity: 0.6 }]}>
                  <Checkbox checked={t.completed} onPress={() => actions.toggleTask(t.id)} label={`${t.completed ? 'Reopen' : 'Complete'} task ${t.title}`} />
                  <View style={{ flex: 1 }}>
                    <T v="body" numberOfLines={2} style={t.completed ? { textDecorationLine: 'line-through' } : undefined}>{t.title}</T>
                    <T v="micro" color={colors.muted}>
                      <T v="micro" color={t.priority === 'HIGH' ? colors.aura : colors.muted}>{t.category}</T> / {t.dueTime}
                    </T>
                  </View>
                  <T v="micro" color={colors.muted}>{t.priority}</T>
                </View>
              ))}
            </View>
          )}
        </View>
      ) : null}

      {on.habits ? (
        <View>
          <SectionHeader label="HABIT CHECK-INS" action={{ label: 'STREAKS', onPress: () => router.push('/habits') }} />
          {s.habits.length === 0 ? (
            <EmptyState title="NO HABITS YET" hint="Add a habit to start a streak." action={{ label: 'ADD HABIT', onPress: () => router.push('/habits') }} />
          ) : (
            <View style={{ gap: space.xs }}>
              {s.habits.slice(0, 4).map((h) => (
                <Pressable
                  key={h.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: h.doneToday }}
                  accessibilityLabel={`${h.title}, ${h.streak} day streak`}
                  onPress={() => actions.toggleHabit(h.id)}
                  style={({ pressed }) => [styles.row, h.doneToday && { borderColor: 'rgba(232, 62, 133, 0.4)' }, pressed && { opacity: 0.85 }]}
                >
                  <View style={{ flex: 1 }}>
                    <T v="body" numberOfLines={2}>{h.title}</T>
                    <T v="micro" color={colors.muted}>
                      <T v="micro" color={colors.aura}>{h.streak}D STREAK</T> / BEST: {h.bestStreak}D
                    </T>
                  </View>
                  <View style={[styles.habitBox, h.doneToday && { backgroundColor: colors.plum, borderColor: colors.rose }]}>
                    {h.doneToday ? <Ionicons name="checkmark" size={16} color={colors.rose} /> : null}
                  </View>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      ) : null}

      <Pair items={vitals} wide={wide} />
      <Pair items={ledger} wide={wide} />

      {activeModules.length > 0 ? (
        <View>
          <SectionHeader label="LIFE MODULES" />
          <Card style={{ padding: 0 }}>
            {activeModules.map((m, i) => (
              <View key={m.key}>
                {i > 0 ? <Divider /> : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${m.label.toLowerCase()}, ${m.note.toLowerCase()}`}
                  onPress={() => router.push(m.route)}
                  style={({ pressed }) => [styles.moduleRow, pressed && { backgroundColor: colors.pressed }]}
                >
                  <T v="bodyLg">{m.label}</T>
                  <View style={{ flex: 1, alignItems: 'flex-end' }}>
                    <T v="micro" color={colors.muted} numberOfLines={1}>{m.note}</T>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                </Pressable>
              </View>
            ))}
          </Card>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  compact: { padding: space.lg, flexGrow: 1 },
  cardFoot: {
    gap: space.xs,
    paddingTop: space.sm,
    marginTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  segments: {
    flexDirection: 'row',
    gap: space.sm,
    marginTop: space.lg,
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: hit + space.md,
    padding: space.md,
    backgroundColor: colors.charcoal,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  habitBox: {
    width: 28,
    height: 28,
    borderWidth: 1,
    borderColor: colors.muted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipBtn: {
    flexBasis: '44%',
    flexGrow: 1,
    minHeight: hit,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  moduleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: hit + space.sm,
    paddingHorizontal: space.lg,
  },
});
