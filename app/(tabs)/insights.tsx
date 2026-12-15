import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { Card, EmptyState, ProgressBar, Screen, SectionHeader, T } from '../../src/components/ui';
import { completionRate, formatMoney, formatNumber, useStore } from '../../src/store';
import { colors, space } from '../../src/theme';

const pct = (n: number) => `${Math.round(n * 100)}%`;
const ratio = (a: number, b: number) => (b > 0 ? a / b : 0);

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexBasis: '47%', flexGrow: 1, backgroundColor: colors.charcoal, borderWidth: 1, borderColor: colors.hairline, padding: space.lg, gap: 2 }}>
      <T v="micro" color={colors.muted}>{label}</T>
      <T v="h1">{value}</T>
    </View>
  );
}

function Observation({ label, text, route, progress }: { label: string; text: string; route: string; progress?: number }) {
  return (
    <Card onPress={() => router.push(route as never)} accessibilityLabel={`${label}. ${text}. Open`} style={{ gap: space.sm }}>
      <T v="micro" color={colors.aura}>{label}</T>
      <T v="bodyLg">{text}</T>
      {progress !== undefined ? <ProgressBar value={progress} /> : null}
    </Card>
  );
}

export default function InsightsScreen() {
  const s = useStore();
  const m = s.user.activeModules;
  const cur = s.user.currency;

  const tasksDone = s.tasks.filter((t) => t.completed).length;
  const tasksOpen = s.tasks.length - tasksDone;
  const rate = completionRate(s);
  const leader = s.habits.reduce<(typeof s.habits)[number] | null>((a, h) => (!a || h.streak > a.streak ? h : a), null);
  const habitsDone = s.habits.filter((h) => h.doneToday).length;
  const waterPct = ratio(s.water.currentMl, s.water.goalMl);
  const budgetPct = ratio(s.expenses.monthSpent, s.expenses.monthBudget);
  const nights = s.sleep.history;
  const sleepAvg = nights.length ? nights.reduce((a, n) => a + n.hours, 0) / nights.length : 0;
  const sleepGoal = s.user.sleepGoalHours;
  const book = s.books.currentlyReading;
  const bookPct = book ? ratio(book.currentPage, book.totalPages) : 0;
  const f = s.fitness;

  const tiles = [
    { key: 'rate', show: m.tasks || m.habits, label: 'COMPLETION RATE', value: pct(rate) },
    { key: 'tasks', show: m.tasks, label: 'TASKS DONE / OPEN', value: `${tasksDone} / ${tasksOpen}` },
    { key: 'water', show: m.water, label: 'WATER OF GOAL', value: pct(waterPct) },
    { key: 'budget', show: m.expenses, label: s.expenses.monthBudget > 0 ? 'MONTH BUDGET USED' : 'SPENT THIS MONTH', value: s.expenses.monthBudget > 0 ? pct(budgetPct) : formatMoney(s.expenses.monthSpent, cur) },
  ].filter((t) => t.show);

  const cards: React.ReactNode[] = [];
  if (m.habits) {
    cards.push(
      leader ? (
        <Observation
          key="habits"
          route="/habits"
          label="HABIT STREAK LEADER"
          text={`${leader.title} IS AT ${leader.streak} DAYS, BEST ${leader.bestStreak}. ${habitsDone} OF ${s.habits.length} HABITS DONE TODAY.`}
          progress={ratio(leader.streak, leader.bestStreak)}
        />
      ) : (
        <EmptyState key="habits" title="NO HABITS YET" hint="Add a habit to see streaks here." action={{ label: 'OPEN HABITS', onPress: () => router.push('/habits') }} />
      ),
    );
  }
  if (m.water) {
    const left = Math.max(0, s.water.goalMl - s.water.currentMl);
    cards.push(
      <Observation
        key="water"
        route="/water"
        label="HYDRATION"
        text={`${formatNumber(s.water.currentMl)} OF ${formatNumber(s.water.goalMl)} ML LOGGED. ${left > 0 ? `${formatNumber(left)} ML TO GO.` : 'GOAL REACHED.'}`}
        progress={waterPct}
      />,
    );
  }
  if (m.expenses) {
    const left = s.expenses.monthBudget - s.expenses.monthSpent;
    cards.push(
      s.expenses.monthBudget <= 0 ? (
        <EmptyState key="expenses" title="NO BUDGET SET" hint="Set a monthly budget to track spending." action={{ label: 'OPEN EXPENSES', onPress: () => router.push('/expenses') }} />
      ) : (
      <Observation
        key="expenses"
        route="/expenses"
        label="BUDGET"
        text={`${formatMoney(s.expenses.monthSpent, cur)} SPENT OF ${formatMoney(s.expenses.monthBudget, cur)}. ${left >= 0 ? `${formatMoney(left, cur)} LEFT THIS MONTH.` : `${formatMoney(-left, cur)} OVER BUDGET.`}`}
        progress={budgetPct}
      />
      ),
    );
  }
  if (m.sleep) {
    cards.push(
      nights.length ? (
        <Observation
          key="sleep"
          route="/sleep"
          label="SLEEP"
          text={`AVERAGE ${sleepAvg.toFixed(1)} H OVER ${nights.length} NIGHTS, ${sleepAvg >= sleepGoal ? 'AT OR ABOVE' : `${(sleepGoal - sleepAvg).toFixed(1)} H BELOW`} YOUR ${sleepGoal} H GOAL.`}
          progress={ratio(sleepAvg, sleepGoal)}
        />
      ) : (
        <EmptyState key="sleep" title="NO SLEEP DATA" action={{ label: 'OPEN SLEEP', onPress: () => router.push('/sleep') }} />
      ),
    );
  }
  if (m.books) {
    cards.push(
      !book ? (
        <EmptyState key="books" title="NO BOOK STARTED" hint="Start a book to track pages." action={{ label: 'OPEN BOOKS', onPress: () => router.push('/books') }} />
      ) : (
      <Observation
        key="books"
        route="/books"
        label="READING"
        text={`${book.title}: PAGE ${book.currentPage} OF ${book.totalPages}, ${pct(bookPct)} DONE. ${s.books.readThisYear} OF ${s.books.goalThisYear} BOOKS THIS YEAR.`}
        progress={bookPct}
      />
      ),
    );
  }
  if (m.fitness) {
    cards.push(
      f.sets.length === 0 && f.recentExercises.length === 0 && f.weekSessions === 0 ? (
        <EmptyState key="fitness" title="NO TRAINING LOGGED" hint="Log a set to see weekly sessions." action={{ label: 'OPEN FITNESS', onPress: () => router.push('/fitness') }} />
      ) : f.weekGoal > 0 ? (
        <Observation
          key="fitness"
          route="/fitness"
          label="TRAINING"
          text={`${f.weekSessions} OF ${f.weekGoal} SESSIONS THIS WEEK${f.weekSessions >= f.weekGoal ? ', GOAL MET' : `, ${f.weekGoal - f.weekSessions} TO GO`}.`}
          progress={ratio(f.weekSessions, f.weekGoal)}
        />
      ) : (
        <Observation
          key="fitness"
          route="/fitness"
          label="TRAINING"
          text={`${f.weekSessions} SESSION${f.weekSessions === 1 ? '' : 'S'} THIS WEEK. SET A CUSTOM SPLIT TO TRACK A WEEKLY TARGET.`}
        />
      ),
    );
  }
  if (m.tasks) {
    cards.push(
      s.tasks.length === 0 ? (
        <EmptyState key="tasks" title="NO TASKS YET" hint="Record a task to see progress." action={{ label: 'OPEN TASKS', onPress: () => router.push('/tasks') }} />
      ) : (
      <Observation
        key="tasks"
        route="/tasks"
        label="TASKS"
        text={tasksOpen === 0 ? `ALL ${s.tasks.length} TASKS DONE.` : `${tasksOpen} OPEN, ${tasksDone} DONE OF ${s.tasks.length}.`}
        progress={ratio(tasksDone, s.tasks.length)}
      />
      ),
    );
  }

  return (
    <Screen title="SYNTHESIS & INSIGHTS">
      {tiles.length === 0 && cards.length === 0 ? (
        <EmptyState title="NO MODULES ACTIVE" hint="Turn modules on in Profile to see insights." action={{ label: 'OPEN PROFILE', onPress: () => router.push('/profile') }} />
      ) : (
        <>
          <View>
            <SectionHeader label="TODAY AT A GLANCE" />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {tiles.map((t) => (
                <Tile key={t.key} label={t.label} value={t.value} />
              ))}
            </View>
          </View>
          <View>
            <SectionHeader label="OBSERVATIONS" />
            <View style={{ gap: space.sm }}>{cards}</View>
          </View>
        </>
      )}
    </Screen>
  );
}
