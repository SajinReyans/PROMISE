import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { Share } from 'react-native';
import {
  clock12,
  computeHabitStreaks,
  dayKey,
  durationLabel,
  nowTime,
  parseClock,
  resolveTimezone,
  shiftDateKey,
  shortDate,
  weekdayShortFromDate,
  weekKey,
  yearMonthKey,
  yesterdayKey,
} from './lib/dates';
import { AppError, isSessionExpiredError } from './lib/errors';
import { generateUuid } from './lib/id';
import { isSupabaseConfigured } from './lib/supabase';
import { countPlannedSplitSessions, createDefaultSplit } from './services/fitness.service';
import { hasMeaningfulLocalData, LEGACY_STATE_KEY, migrationService, MigrationSummary } from './services/migration.service';
import { profileService } from './services/profile.service';
import { NewSyncOp, syncService, SyncStatusState } from './services/sync.service';
import {
  AppState,
  Book,
  CurrentBook,
  Exercise,
  ExpenseCategory,
  Habit,
  ModuleKey,
  Priority,
  SleepNight,
  Task,
  Transaction,
  User,
  WaterLog,
  WorkoutSet,
  WorkoutSplitDay,
  WorkoutSplitExercise,
} from './types/app';

export type {
  AppState,
  Book,
  CurrentBook,
  Exercise,
  ExpenseCategory,
  Habit,
  ModuleKey,
  Priority,
  SleepNight,
  Task,
  Transaction,
  User,
  WaterLog,
  WorkoutSet,
  WorkoutSplitDay,
  WorkoutSplitExercise,
};

export { dayKey, parseClock };

// The app ships empty: no names, entries or numbers. Goals and expense categories are starting defaults.
export const initialData: AppState = {
  lastActiveDate: '',
  user: {
    name: '',
    email: '',
    timezone: '',
    currency: '₹',
    waterGoalMl: 2500,
    sleepGoalHours: 8,
    reducedMotion: false,
    avatarPath: null,
    avatarUrl: null,
    activeModules: { tasks: true, habits: true, fitness: true, expenses: true, books: true, water: true, sleep: true },
  },
  tasks: [],
  habits: [],
  habitHistory: {},
  water: { currentMl: 0, goalMl: 2500, logs: [] },
  fitness: {
    lastWorkout: '',
    nextSession: '',
    weekSessions: 0,
    weekGoal: 0,
    recentExercises: [],
    sets: [],
    allSets: [],
    split: createDefaultSplit(),
  },
  expenses: {
    monthBudget: 0,
    monthSpent: 0,
    todaySpent: 0,
    categories: [
      { name: 'FOOD & GROCERIES', spent: 0, budget: 0 },
      { name: 'TRANSPORT', spent: 0, budget: 0 },
      { name: 'BILLS & UTILITIES', spent: 0, budget: 0 },
      { name: 'HEALTH & FITNESS', spent: 0, budget: 0 },
      { name: 'OTHER', spent: 0, budget: 0 },
    ],
    transactions: [],
  },
  books: { currentlyReading: null, readThisYear: 0, goalThisYear: 12, shelf: [] },
  sleep: { lastNightDuration: '', sleepScore: 0, bedTime: '', wakeTime: '', weeklyAverage: '', history: [] },
};

export interface ToastState {
  id: number;
  message: string;
  undo?: () => void;
}

export interface ToggleHabitResult {
  habitId: string;
  habitTitle: string;
  targetDate: string;
  isToday: boolean;
  done: boolean;
  streak: number;
  bestStreak: number;
}

export interface ToggleTaskResult {
  taskId: string;
  taskTitle: string;
  completed: boolean;
}

export type QuickLogMode = 'menu' | 'task' | 'expense' | 'set';

export interface MigrationPromptState {
  userId: string;
  summary: MigrationSummary;
  localState: AppState;
}

export interface UIState {
  hydrated: boolean;
  quickLogOpen: boolean;
  quickLogMode: QuickLogMode;
  toast: ToastState | null;
  sync: SyncStatusState;
  migrationPrompt: MigrationPromptState | null;
}

const userStorageKey = (userId: string | null) => (userId ? `${LEGACY_STATE_KEY}_${userId}` : LEGACY_STATE_KEY);
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

let activeUserId: string | null = null;
let activeUserEmail = '';
let state: AppState = clone(initialData);
let ui: UIState = {
  hydrated: false,
  quickLogOpen: false,
  quickLogMode: 'menu',
  toast: null,
  sync: syncService.getStatus(),
  migrationPrompt: null,
};
let toastSeq = 0;
let sortCursor = -Date.now();
const listeners = new Set<() => void>();

syncService.subscribeStatus((sync) => {
  ui = { ...ui, sync };
  emit();
});

function emit() {
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** Whole app state. Derive values in the component; never select into new arrays here. */
export function useStore(): AppState {
  return useSyncExternalStore(subscribe, () => state, () => state);
}

export function useUI(): UIState {
  return useSyncExternalStore(subscribe, () => ui, () => ui);
}

function setUI(patch: Partial<UIState>) {
  ui = { ...ui, ...patch };
  emit();
}

function persist(targetUserId = activeUserId) {
  AsyncStorage.setItem(userStorageKey(targetUserId), JSON.stringify(state)).catch(() => {});
}

function nextSortOrder(): number {
  sortCursor -= 1;
  return sortCursor;
}

function queueAndFlush(op: NewSyncOp | null) {
  if (!op || !activeUserId) return;
  void syncService.enqueue(op).then(() => {
    if (activeUserId) void syncService.flush(activeUserId);
  });
}

function showToast(message: string, undo?: () => void) {
  setUI({ toast: { id: ++toastSeq, message, undo } });
}

/** Apply a change. With a message, shows a toast; undoable restores the state from before the change. */
function commit(
  mutate: (draft: AppState) => void,
  message?: string,
  undoable = true,
  syncOps?: { forward?: NewSyncOp[]; undo?: NewSyncOp[] },
) {
  const prev = state;
  const next = clone(state);
  mutate(next);
  state = next;
  persist();
  emit();

  if (syncOps?.forward) {
    for (const op of syncOps.forward) {
      queueAndFlush(op);
    }
  }

  if (message) {
    showToast(
      message,
      undoable
        ? () => {
            state = prev;
            persist();
            ui = { ...ui, toast: null };
            emit();
            if (syncOps?.undo) {
              for (const op of syncOps.undo) {
                queueAndFlush(op);
              }
            }
          }
        : undefined,
    );
  }
}

function recomputeSleepDerived(s: AppState) {
  const sl = s.sleep;
  sl.history.sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));
  sl.history = sl.history.slice(-7);
  if (sl.history.length === 0) {
    sl.lastNightDuration = '';
    sl.sleepScore = 0;
    sl.bedTime = '';
    sl.wakeTime = '';
    sl.weeklyAverage = '';
    return;
  }
  const latest = sl.history[sl.history.length - 1];
  sl.lastNightDuration = durationLabel(latest.hours);
  sl.bedTime = latest.bedMinutes !== undefined ? clock12(latest.bedMinutes) : sl.bedTime;
  sl.wakeTime = latest.wakeMinutes !== undefined ? clock12(latest.wakeMinutes) : sl.wakeTime;
  sl.weeklyAverage = durationLabel(sl.history.reduce((a, n) => a + n.hours, 0) / sl.history.length);
  sl.sleepScore = latest.score ?? Math.round(Math.min(1, latest.hours / s.user.sleepGoalHours) * 100);
}

function recomputeFitnessDerived(s: AppState, today = dayKey()) {
  const allSets = s.fitness.allSets ?? s.fitness.sets;
  const monday = weekKey(today);
  const weekDates = new Set(allSets.filter((x) => x.date >= monday).map((x) => x.date));
  s.fitness.weekSessions = weekDates.size;
  s.fitness.weekGoal = countPlannedSplitSessions(s.fitness.split);
  s.fitness.sets = allSets.filter((x) => x.date === today);

  if (allSets.length > 0) {
    const sortedAll = [...allSets].sort((a, b) => (b.loggedAt ?? '').localeCompare(a.loggedAt ?? ''));
    s.fitness.lastWorkout = sortedAll[0].exercise;

    const byName = new Map<string, WorkoutSet[]>();
    for (const setItem of sortedAll) {
      const list = byName.get(setItem.exercise) ?? [];
      list.push(setItem);
      byName.set(setItem.exercise, list);
    }

    const updatedExercises: Exercise[] = [];
    for (const [name, list] of byName.entries()) {
      const latest = list[0];
      const prKg = list.reduce((m, x) => Math.max(m, x.loadKg), 0);
      const setsTodayCount = list.filter((x) => x.date === today).length;
      const existing = s.fitness.recentExercises.find((e) => e.name === name);
      updatedExercises.push({
        id: existing?.id,
        name,
        sets: `${setsTodayCount} SET${setsTodayCount === 1 ? '' : 'S'}`,
        topWeight: `${latest.loadKg} KG x ${latest.reps} REPS`,
        pr: `${prKg} KG`,
      });
    }
    s.fitness.recentExercises = updatedExercises;
  } else {
    s.fitness.lastWorkout = '';
    s.fitness.recentExercises = [];
  }
}

/** Resets the per-day, per-week, per-month and per-year counters when the date has moved on. */
function rollover(s: AppState, today: string) {
  const last = s.lastActiveDate;
  if (last === today) return false;
  if (last) {
    const yesterday = yesterdayKey();
    s.water.currentMl = 0;
    s.water.logs = [];
    s.expenses.todaySpent = 0;
    s.fitness.sets = [];
    s.habits.forEach((h) => {
      if (!(h.doneToday && last === yesterday)) h.streak = 0;
      h.doneToday = false;
    });
    if (last.slice(0, 7) !== today.slice(0, 7)) {
      s.expenses.monthSpent = 0;
      s.expenses.categories.forEach((c) => (c.spent = 0));
    }
    if (weekKey(last) !== weekKey(today)) s.fitness.weekSessions = 0;
    if (last.slice(0, 4) !== today.slice(0, 4)) s.books.readThisYear = 0;
  }
  s.lastActiveDate = today;
  return true;
}

function applyRollover() {
  const next = clone(state);
  const today = dayKey();
  if (rollover(next, today)) {
    state = next;
    persist();
    emit();
    if (activeUserId) {
      queueAndFlush({
        userId: activeUserId,
        type: 'profile_update',
        payload: { lastActiveDate: today },
      });
    }
  }
}

export async function hydrate(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(userStorageKey(activeUserId));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppState>;
      const split = parsed.fitness?.split?.length === 7 ? parsed.fitness.split : createDefaultSplit();
      state = {
        ...clone(initialData),
        ...parsed,
        fitness: {
          ...clone(initialData.fitness),
          ...(parsed.fitness ?? {}),
          split,
          weekGoal: countPlannedSplitSessions(split),
          allSets: parsed.fitness?.allSets ?? parsed.fitness?.sets ?? [],
        },
      };
    }
  } catch {
    // keep the empty state
  }
  applyRollover();
  setUI({ hydrated: true });
}

export async function hydrateForUser(userId: string, email: string): Promise<void> {
  const userChanged = activeUserId !== userId;
  activeUserId = userId;
  activeUserEmail = email;

  if (userChanged) {
    state = clone(initialData);
    state.user.email = email;
    state.user.timezone = resolveTimezone();
  }

  try {
    const raw = await AsyncStorage.getItem(userStorageKey(userId));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppState>;
      const split = parsed.fitness?.split?.length === 7 ? parsed.fitness.split : createDefaultSplit();
      state = {
        ...clone(initialData),
        ...parsed,
        user: { ...clone(initialData.user), ...(parsed.user ?? {}), email },
        fitness: {
          ...clone(initialData.fitness),
          ...(parsed.fitness ?? {}),
          split,
          weekGoal: countPlannedSplitSessions(split),
          allSets: parsed.fitness?.allSets ?? parsed.fitness?.sets ?? [],
        },
      };
    }
  } catch {
    // keep initialized state
  }

  applyRollover();
  setUI({ hydrated: true });

  await syncWithCloud(userId, email);
}

export async function syncWithCloud(userId = activeUserId, email = activeUserEmail): Promise<void> {
  if (!userId || !isSupabaseConfigured()) return;

  try {
    const migration = await migrationService.checkNeedsMigration(userId);
    if (migration.needed && migration.summary && migration.localState) {
      setUI({
        migrationPrompt: {
          userId,
          summary: migration.summary,
          localState: migration.localState,
        },
      });
    }

    const flushResult = await syncService.flush(userId);
    const pending = await syncService.getPendingCount(userId);

    if (pending === 0 && flushResult.failed === 0) {
      const today = dayKey();
      const remote = await profileService.fetchFullState(userId, email, today);

      const migStatus = await migrationService.getStatusForUser(userId);
      if (hasMeaningfulLocalData(state) && !hasMeaningfulLocalData(remote) && !migStatus) {
        return;
      }

      if (!remote.user.timezone) {
        const tz = resolveTimezone();
        remote.user.timezone = tz;
        queueAndFlush({ userId, type: 'profile_update', payload: { timezone: tz, lastActiveDate: today } });
      }

      state = remote;
      persist(userId);
      emit();
    }
  } catch (err) {
    if (isSessionExpiredError(err)) {
      throw err;
    }
  }
}

export function clearSessionState() {
  activeUserId = null;
  activeUserEmail = '';
  state = clone(initialData);
  setUI({ quickLogOpen: false, toast: null, migrationPrompt: null, hydrated: true });
}

export const actions = {
  // tasks
  addTask(input: { title: string; category: string; priority: Priority; dueTime?: string }) {
    const id = generateUuid();
    const title = input.title.trim().toUpperCase();
    const dueTime = input.dueTime?.trim().toUpperCase() || 'TODAY';
    const sortOrder = nextSortOrder();
    const uid = activeUserId;

    commit(
      (s) => {
        s.tasks.unshift({
          id,
          title,
          category: input.category,
          priority: input.priority,
          dueTime,
          completed: false,
        });
      },
      'TASK RECORDED',
      true,
      uid
        ? {
            forward: [{ userId: uid, type: 'task_create', payload: { id, title, category: input.category, priority: input.priority, dueTime, sortOrder } }],
            undo: [{ userId: uid, type: 'task_delete', payload: { id } }],
          }
        : undefined,
    );
  },

  toggleTask(id: string): ToggleTaskResult | null {
    const prevTask = state.tasks.find((t) => t.id === id);
    if (!prevTask) return null;
    const done = !prevTask.completed;
    const uid = activeUserId;

    commit(
      (s) => {
        const t = s.tasks.find((x) => x.id === id);
        if (t) t.completed = done;
      },
      done ? 'TASK FULFILLED' : 'TASK REOPENED',
      true,
      uid
        ? {
            forward: [{ userId: uid, type: 'task_toggle', payload: { id, completed: done } }],
            undo: [{ userId: uid, type: 'task_toggle', payload: { id, completed: !done } }],
          }
        : undefined,
    );

    return {
      taskId: id,
      taskTitle: prevTask.title,
      completed: done,
    };
  },

  deleteTask(id: string) {
    const idx = state.tasks.findIndex((t) => t.id === id);
    const removed = idx >= 0 ? state.tasks[idx] : null;
    const uid = activeUserId;

    commit(
      (s) => {
        s.tasks = s.tasks.filter((t) => t.id !== id);
      },
      'TASK REMOVED',
      true,
      uid && removed
        ? {
            forward: [{ userId: uid, type: 'task_delete', payload: { id } }],
            undo: [
              {
                userId: uid,
                type: 'task_create',
                payload: {
                  id: removed.id,
                  title: removed.title,
                  category: removed.category,
                  priority: removed.priority,
                  dueTime: removed.dueTime,
                  sortOrder: idx,
                },
              },
              ...(removed.completed ? [{ userId: uid, type: 'task_toggle' as const, payload: { id: removed.id, completed: true } }] : []),
            ],
          }
        : undefined,
    );
  },

  // habits
  addHabit(input: { title: string; category: string }) {
    const id = generateUuid();
    const title = input.title.trim().toUpperCase();
    const category = input.category.trim().toUpperCase();
    const uid = activeUserId;

    commit(
      (s) => {
        s.habits.push({ id, title, category, streak: 0, bestStreak: 0, doneToday: false });
        if (!s.habitHistory) s.habitHistory = {};
        s.habitHistory[id] = [];
      },
      'HABIT ADDED',
      true,
      uid
        ? {
            forward: [{ userId: uid, type: 'habit_create', payload: { id, title, category } }],
            undo: [{ userId: uid, type: 'habit_delete', payload: { id } }],
          }
        : undefined,
    );
  },

  updateHabit(id: string, input: { title: string; category: string }) {
    const prevHabit = state.habits.find((h) => h.id === id);
    if (!prevHabit) return;
    const title = input.title.trim().toUpperCase();
    const category = input.category.trim().toUpperCase();
    if (!title) return;
    const uid = activeUserId;

    commit(
      (s) => {
        const h = s.habits.find((x) => x.id === id);
        if (h) {
          h.title = title;
          h.category = category;
        }
      },
      'HABIT UPDATED',
      true,
      uid
        ? {
            forward: [{ userId: uid, type: 'habit_update', payload: { id, title, category } }],
            undo: [{ userId: uid, type: 'habit_update', payload: { id, title: prevHabit.title, category: prevHabit.category } }],
          }
        : undefined,
    );
  },

  toggleHabit(id: string, targetDate = dayKey(), explicitDone?: boolean): ToggleHabitResult | null {
    const prev = state.habits.find((h) => h.id === id);
    if (!prev) return null;
    const today = dayKey();
    if (targetDate > today) return null;

    const existingDates = state.habitHistory?.[id];
    const baseDates = new Set<string>(existingDates ?? []);
    if (!existingDates && prev.streak > 0) {
      const anchor = prev.doneToday ? today : shiftDateKey(today, -1);
      for (let i = 0; i < prev.streak; i += 1) {
        baseDates.add(shiftDateKey(anchor, -i));
      }
    }

    const currentlyDoneOnTarget = baseDates.has(targetDate);
    const willBeDone = explicitDone !== undefined ? explicitDone : !currentlyDoneOnTarget;
    const nextDates = new Set(baseDates);
    if (willBeDone) nextDates.add(targetDate);
    else nextDates.delete(targetDate);
    const nextArr = Array.from(nextDates).sort().reverse();
    const stats = computeHabitStreaks(nextArr, today);
    const uid = activeUserId;

    commit(
      (s) => {
        const h = s.habits.find((x) => x.id === id);
        if (!h) return;
        if (!s.habitHistory) s.habitHistory = {};
        s.habitHistory[id] = nextArr;

        h.doneToday = stats.doneToday;
        h.streak = stats.streak;
        h.bestStreak = stats.bestStreak;
      },
      targetDate === today
        ? willBeDone
          ? 'HABIT STREAK REINFORCED'
          : 'HABIT UNCHECKED'
        : willBeDone
          ? `HABIT LOGGED FOR ${targetDate}`
          : `HABIT REMOVED FOR ${targetDate}`,
      true,
      uid
        ? {
            forward: [{ userId: uid, type: 'habit_toggle', payload: { habitId: id, localDate: targetDate, done: willBeDone, todayDate: today } }],
            undo: [{ userId: uid, type: 'habit_toggle', payload: { habitId: id, localDate: targetDate, done: !willBeDone, todayDate: today } }],
          }
        : undefined,
    );

    return {
      habitId: id,
      habitTitle: prev.title,
      targetDate,
      isToday: targetDate === today,
      done: willBeDone,
      streak: stats.streak,
      bestStreak: stats.bestStreak,
    };
  },

  deleteHabit(id: string) {
    const removed = state.habits.find((h) => h.id === id);
    const removedDates = state.habitHistory?.[id] ?? [];
    const today = dayKey();
    const uid = activeUserId;

    commit(
      (s) => {
        s.habits = s.habits.filter((h) => h.id !== id);
        if (s.habitHistory) delete s.habitHistory[id];
      },
      'HABIT REMOVED',
      true,
      uid && removed
        ? {
            forward: [{ userId: uid, type: 'habit_delete', payload: { id } }],
            undo: [
              { userId: uid, type: 'habit_create', payload: { id: removed.id, title: removed.title, category: removed.category } },
              ...removedDates.map((d) => ({
                userId: uid,
                type: 'habit_toggle' as const,
                payload: { habitId: removed.id, localDate: d, done: true, todayDate: today },
              })),
            ],
          }
        : undefined,
    );
  },

  // water
  logWater(amountMl: number) {
    const id = generateUuid();
    const today = dayKey();
    const loggedAt = new Date().toISOString();
    const uid = activeUserId;

    commit(
      (s) => {
        s.water.currentMl += amountMl;
        s.water.logs.unshift({ id, time: nowTime(), amount: amountMl });
      },
      `+${amountMl}ML WATER RECORDED`,
      true,
      uid
        ? {
            forward: [{ userId: uid, type: 'water_log', payload: { id, amountMl, localDate: today, loggedAt } }],
            undo: [{ userId: uid, type: 'water_delete', payload: { id } }],
          }
        : undefined,
    );
  },

  // expenses
  addExpense(input: { amount: number; desc: string; category: string }) {
    const id = generateUuid();
    const amt = Math.max(0, input.amount);
    const desc = input.desc.trim().toUpperCase();
    const today = dayKey();
    const occurredAt = new Date().toISOString();
    const uid = activeUserId;

    commit(
      (s) => {
        s.expenses.transactions.unshift({ id, desc, amount: amt, category: input.category, time: `${shortDate()}, ${nowTime()}` });
        s.expenses.monthSpent += amt;
        s.expenses.todaySpent += amt;
        const cat = s.expenses.categories.find((c) => c.name === input.category);
        if (cat) cat.spent += amt;
      },
      `${state.user.currency}${formatNumber(amt)} LOGGED`,
      true,
      uid
        ? {
            forward: [
              { userId: uid, type: 'expense_add', payload: { id, amount: amt, desc, categoryName: input.category, localDate: today, occurredAt } },
            ],
            undo: [{ userId: uid, type: 'expense_delete', payload: { id } }],
          }
        : undefined,
    );
  },

  setBudget(amount: number) {
    const rounded = Math.max(0, Math.round(amount));
    const ym = yearMonthKey();
    const uid = activeUserId;

    commit(
      (s) => {
        s.expenses.monthBudget = rounded;
      },
      'BUDGET SAVED',
      false,
      uid
        ? {
            forward: [{ userId: uid, type: 'expense_set_budget', payload: { yearMonth: ym, amount: rounded } }],
          }
        : undefined,
    );
  },

  // fitness
  /** Records a set. The first set of a day counts as a session; the exercise joins the tracker list. */
  logSet(input: { exercise: string; loadKg: number; reps: number; date?: string }) {
    const id = generateUuid();
    const name = input.exercise.trim().toUpperCase();
    const today = dayKey();
    const targetDate = input.date ?? today;
    const loggedAt = new Date().toISOString();
    const uid = activeUserId;

    commit(
      (s) => {
        const newSet: WorkoutSet = {
          id,
          exercise: name,
          loadKg: input.loadKg,
          reps: input.reps,
          time: nowTime(),
          date: targetDate,
          loggedAt,
        };
        if (!s.fitness.allSets) s.fitness.allSets = [...s.fitness.sets];
        s.fitness.allSets.unshift(newSet);
        recomputeFitnessDerived(s, today);
      },
      `SET RECORDED: ${name} ${input.loadKg}KG x ${input.reps}`,
      true,
      uid
        ? {
            forward: [
              {
                userId: uid,
                type: 'fitness_log_set',
                payload: { id, exerciseName: name, loadKg: input.loadKg, reps: input.reps, localDate: targetDate, loggedAt },
              },
            ],
            undo: [{ userId: uid, type: 'fitness_delete_set', payload: { id } }],
          }
        : undefined,
    );
  },

  updateSet(id: string, input: { loadKg: number; reps: number }) {
    const allSets = state.fitness.allSets ?? state.fitness.sets;
    const prevSet = allSets.find((x) => x.id === id);
    if (!prevSet) return;
    const loadKg = Math.max(0, input.loadKg);
    const reps = Math.max(1, Math.round(input.reps));
    const today = dayKey();
    const uid = activeUserId;

    commit(
      (s) => {
        if (!s.fitness.allSets) s.fitness.allSets = [...s.fitness.sets];
        const target = s.fitness.allSets.find((x) => x.id === id);
        if (target) {
          target.loadKg = loadKg;
          target.reps = reps;
        }
        recomputeFitnessDerived(s, today);
      },
      `SET UPDATED: ${loadKg}KG x ${reps}`,
      true,
      uid
        ? {
            forward: [{ userId: uid, type: 'fitness_update_set', payload: { id, loadKg, reps } }],
            undo: [{ userId: uid, type: 'fitness_update_set', payload: { id, loadKg: prevSet.loadKg, reps: prevSet.reps } }],
          }
        : undefined,
    );
  },

  deleteSet(id: string) {
    const allSets = state.fitness.allSets ?? state.fitness.sets;
    const prevSet = allSets.find((x) => x.id === id);
    if (!prevSet) return;
    const today = dayKey();
    const uid = activeUserId;

    commit(
      (s) => {
        if (!s.fitness.allSets) s.fitness.allSets = [...s.fitness.sets];
        s.fitness.allSets = s.fitness.allSets.filter((x) => x.id !== id);
        recomputeFitnessDerived(s, today);
      },
      'SET REMOVED',
      true,
      uid
        ? {
            forward: [{ userId: uid, type: 'fitness_delete_set', payload: { id } }],
            undo: [
              {
                userId: uid,
                type: 'fitness_log_set',
                payload: {
                  id: prevSet.id,
                  exerciseName: prevSet.exercise,
                  loadKg: prevSet.loadKg,
                  reps: prevSet.reps,
                  localDate: prevSet.date,
                  loggedAt: prevSet.loggedAt ?? new Date().toISOString(),
                },
              },
            ],
          }
        : undefined,
    );
  },

  setNextSession(text: string) {
    const nextSession = text.trim().toUpperCase();
    const uid = activeUserId;

    commit(
      (s) => {
        s.fitness.nextSession = nextSession;
      },
      'SESSION PLANNED',
      false,
      uid ? { forward: [{ userId: uid, type: 'fitness_set_next_session', payload: { nextSession } }] } : undefined,
    );
  },

  saveWorkoutSplit(days: WorkoutSplitDay[]) {
    const normalized: WorkoutSplitDay[] = days.map((d) => ({
      id: d.id,
      dayOfWeek: d.dayOfWeek,
      workoutName: d.isRestDay ? '' : d.workoutName.trim().toUpperCase(),
      isRestDay: d.isRestDay,
      exercises: d.isRestDay
        ? []
        : d.exercises
            .filter((ex) => ex.exerciseName.trim().length > 0)
            .map((ex, idx) => ({
              id: ex.id || generateUuid(),
              exerciseName: ex.exerciseName.trim().toUpperCase(),
              targetSets: Math.max(1, Math.min(50, Math.round(ex.targetSets))),
              targetReps: Math.max(1, Math.min(500, Math.round(ex.targetReps))),
              sortOrder: idx,
            })),
    }));
    const prevSplit = clone(state.fitness.split ?? createDefaultSplit());
    const uid = activeUserId;

    commit(
      (s) => {
        s.fitness.split = normalized;
        s.fitness.weekGoal = countPlannedSplitSessions(normalized);
      },
      'WORKOUT SPLIT SAVED',
      true,
      uid
        ? {
            forward: [{ userId: uid, type: 'fitness_save_split', payload: { days: normalized } }],
            undo: [{ userId: uid, type: 'fitness_save_split', payload: { days: prevSplit } }],
          }
        : undefined,
    );
  },

  // books
  updateBookPages(delta: number) {
    const b = state.books.currentlyReading;
    if (!b) return;
    const page = Math.min(b.totalPages, Math.max(0, b.currentPage + delta));
    const uid = activeUserId;

    commit(
      (s) => {
        if (s.books.currentlyReading) s.books.currentlyReading.currentPage = page;
      },
      `PAGE ${page} OF ${b.totalPages} SAVED`,
      false,
      uid && b.id
        ? {
            forward: [{ userId: uid, type: 'book_update_pages', payload: { bookId: b.id, currentPage: page } }],
          }
        : undefined,
    );
  },

  addBook(input: { title: string; author: string; pages: number }) {
    const id = generateUuid();
    const title = input.title.trim().toUpperCase();
    const author = input.author.trim().toUpperCase();
    const pages = Math.max(1, Math.round(input.pages));
    const shelfOrder = Math.abs(nextSortOrder());
    const uid = activeUserId;

    commit(
      (s) => {
        s.books.shelf.push({ id, title, author, pages, currentPage: 0, status: 'PLANNED' });
      },
      'BOOK ADDED TO SHELF',
      true,
      uid
        ? {
            forward: [{ userId: uid, type: 'book_add', payload: { id, title, author, pages, shelfOrder } }],
            undo: [{ userId: uid, type: 'book_delete', payload: { bookId: id } }],
          }
        : undefined,
    );
  },

  /** Puts a new book on the desk. A book already being read goes back to the shelf as planned, preserving currentPage. */
  startReading(input: { title: string; author: string; totalPages: number }) {
    const id = generateUuid();
    const title = input.title.trim().toUpperCase();
    const author = input.author.trim().toUpperCase();
    const totalPages = Math.max(1, Math.round(input.totalPages));
    const today = dayKey();
    const prevCur = state.books.currentlyReading;
    const uid = activeUserId;

    commit(
      (s) => {
        const cur = s.books.currentlyReading;
        if (cur) {
          s.books.shelf.unshift({
            id: cur.id,
            title: cur.title,
            author: cur.author,
            pages: cur.totalPages,
            currentPage: cur.currentPage,
            status: 'PLANNED',
          });
        }
        s.books.currentlyReading = {
          id,
          title,
          author,
          currentPage: 0,
          totalPages,
          startedDate: shortDate(),
        };
      },
      'NOW READING',
      true,
      uid
        ? {
            forward: [{ userId: uid, type: 'book_start', payload: { bookId: id, title, author, totalPages, startedDate: today, fromExisting: false } }],
            undo: [
              { userId: uid, type: 'book_delete', payload: { bookId: id } },
              ...(prevCur?.id
                ? [
                    {
                      userId: uid,
                      type: 'book_start' as const,
                      payload: {
                        bookId: prevCur.id,
                        title: prevCur.title,
                        author: prevCur.author,
                        totalPages: prevCur.totalPages,
                        startedDate: today,
                        fromExisting: true,
                      },
                    },
                  ]
                : []),
            ],
          }
        : undefined,
    );
  },

  startFromShelf(index: number) {
    const target = state.books.shelf[index];
    if (!target) return;
    const targetId = target.id ?? generateUuid();
    const prevCur = state.books.currentlyReading;
    const today = dayKey();
    const uid = activeUserId;

    commit(
      (s) => {
        const [book] = s.books.shelf.splice(index, 1);
        if (!book) return;
        const cur = s.books.currentlyReading;
        if (cur) {
          s.books.shelf.unshift({
            id: cur.id,
            title: cur.title,
            author: cur.author,
            pages: cur.totalPages,
            currentPage: cur.currentPage,
            status: 'PLANNED',
          });
        }
        s.books.currentlyReading = {
          id: targetId,
          title: book.title,
          author: book.author,
          currentPage: book.currentPage ?? 0,
          totalPages: Math.max(1, book.pages),
          startedDate: shortDate(),
        };
      },
      'NOW READING',
      true,
      uid
        ? {
            forward: [
              {
                userId: uid,
                type: 'book_start',
                payload: {
                  bookId: targetId,
                  title: target.title,
                  author: target.author,
                  totalPages: Math.max(1, target.pages),
                  startedDate: today,
                  fromExisting: Boolean(target.id),
                },
              },
            ],
            undo: prevCur?.id
              ? [
                  {
                    userId: uid,
                    type: 'book_start',
                    payload: {
                      bookId: prevCur.id,
                      title: prevCur.title,
                      author: prevCur.author,
                      totalPages: prevCur.totalPages,
                      startedDate: today,
                      fromExisting: true,
                    },
                  },
                ]
              : undefined,
          }
        : undefined,
    );
  },

  finishBook() {
    const cur = state.books.currentlyReading;
    if (!cur) return;
    const completedAt = new Date().toISOString();
    const uid = activeUserId;

    commit(
      (s) => {
        const current = s.books.currentlyReading;
        if (!current) return;
        s.books.shelf.unshift({
          id: current.id,
          title: current.title,
          author: current.author,
          pages: current.totalPages,
          currentPage: current.totalPages,
          status: 'COMPLETED',
        });
        s.books.readThisYear += 1;
        s.books.currentlyReading = null;
      },
      'BOOK FINISHED',
      true,
      uid && cur.id
        ? {
            forward: [{ userId: uid, type: 'book_finish', payload: { bookId: cur.id, completedAt } }],
            undo: [
              {
                userId: uid,
                type: 'book_start',
                payload: {
                  bookId: cur.id,
                  title: cur.title,
                  author: cur.author,
                  totalPages: cur.totalPages,
                  startedDate: dayKey(),
                  fromExisting: true,
                },
              },
              { userId: uid, type: 'book_update_pages', payload: { bookId: cur.id, currentPage: cur.currentPage } },
            ],
          }
        : undefined,
    );
  },

  // sleep
  logSleepMinutes(input: { date?: string; bedMinutes: number; wakeMinutes: number }): boolean {
    const bed = Math.max(0, Math.min(1439, Math.round(input.bedMinutes)));
    const wake = Math.max(0, Math.min(1439, Math.round(input.wakeMinutes)));
    if (bed === wake) return false;

    const id = generateUuid();
    const targetDate = input.date ?? dayKey();
    const hours = (((wake - bed) % 1440) + 1440) % 1440 / 60;
    const roundedHours = Math.round(hours * 10) / 10;
    const sleepScore = Math.round(Math.min(1, hours / state.user.sleepGoalHours) * 100);
    const uid = activeUserId;

    commit(
      (s) => {
        s.sleep.history.push({
          id,
          day: weekdayShortFromDate(targetDate),
          hours: roundedHours,
          date: targetDate,
          bedMinutes: bed,
          wakeMinutes: wake,
          score: sleepScore,
        });
        recomputeSleepDerived(s);
      },
      `SLEEP LOGGED: ${durationLabel(hours)}`,
      true,
      uid
        ? {
            forward: [
              {
                userId: uid,
                type: 'sleep_log',
                payload: {
                  id,
                  localDate: targetDate,
                  bedMinutes: bed,
                  wakeMinutes: wake,
                  durationHours: roundedHours,
                  sleepScore,
                },
              },
            ],
            undo: [{ userId: uid, type: 'sleep_delete', payload: { id } }],
          }
        : undefined,
    );
    return true;
  },

  /** bed and wake as clock text (see parseClock). Returns false when either time is unreadable or they match. */
  logSleep(input: { bed: string; wake: string; date?: string }): boolean {
    const bed = parseClock(input.bed);
    const wake = parseClock(input.wake);
    if (bed === null || wake === null || bed === wake) return false;
    return this.logSleepMinutes({ date: input.date, bedMinutes: bed, wakeMinutes: wake });
  },

  updateSleep(input: { id: string; date: string; bedMinutes: number; wakeMinutes: number }): boolean {
    const prev = state.sleep.history.find((n) => n.id === input.id);
    if (!prev) return false;
    const bed = Math.max(0, Math.min(1439, Math.round(input.bedMinutes)));
    const wake = Math.max(0, Math.min(1439, Math.round(input.wakeMinutes)));
    if (bed === wake) return false;

    const hours = (((wake - bed) % 1440) + 1440) % 1440 / 60;
    const roundedHours = Math.round(hours * 10) / 10;
    const sleepScore = Math.round(Math.min(1, hours / state.user.sleepGoalHours) * 100);
    const uid = activeUserId;

    commit(
      (s) => {
        const entry = s.sleep.history.find((n) => n.id === input.id);
        if (!entry) return;
        entry.date = input.date;
        entry.day = weekdayShortFromDate(input.date);
        entry.hours = roundedHours;
        entry.bedMinutes = bed;
        entry.wakeMinutes = wake;
        entry.score = sleepScore;
        recomputeSleepDerived(s);
      },
      `SLEEP UPDATED: ${durationLabel(hours)}`,
      true,
      uid
        ? {
            forward: [
              {
                userId: uid,
                type: 'sleep_update',
                payload: {
                  id: input.id,
                  localDate: input.date,
                  bedMinutes: bed,
                  wakeMinutes: wake,
                  durationHours: roundedHours,
                  sleepScore,
                },
              },
            ],
            undo:
              prev.bedMinutes !== undefined && prev.wakeMinutes !== undefined && prev.date
                ? [
                    {
                      userId: uid,
                      type: 'sleep_update',
                      payload: {
                        id: prev.id ?? input.id,
                        localDate: prev.date,
                        bedMinutes: prev.bedMinutes,
                        wakeMinutes: prev.wakeMinutes,
                        durationHours: prev.hours,
                        sleepScore: prev.score ?? Math.round(Math.min(1, prev.hours / state.user.sleepGoalHours) * 100),
                      },
                    },
                  ]
                : undefined,
          }
        : undefined,
    );
    return true;
  },

  deleteSleep(id: string) {
    const prev = state.sleep.history.find((n) => n.id === id);
    if (!prev) return;
    const uid = activeUserId;

    commit(
      (s) => {
        s.sleep.history = s.sleep.history.filter((n) => n.id !== id);
        recomputeSleepDerived(s);
      },
      'SLEEP RECORD REMOVED',
      true,
      uid && prev.bedMinutes !== undefined && prev.wakeMinutes !== undefined && prev.date
        ? {
            forward: [{ userId: uid, type: 'sleep_delete', payload: { id } }],
            undo: [
              {
                userId: uid,
                type: 'sleep_log',
                payload: {
                  id,
                  localDate: prev.date,
                  bedMinutes: prev.bedMinutes,
                  wakeMinutes: prev.wakeMinutes,
                  durationHours: prev.hours,
                  sleepScore: prev.score ?? Math.round(Math.min(1, prev.hours / state.user.sleepGoalHours) * 100),
                },
              },
            ],
          }
        : undefined,
    );
  },

  // profile
  updateUser(patch: Partial<Omit<User, 'activeModules' | 'avatarUrl'>>) {
    const uid = activeUserId;
    const { email: _ignoredEmail, ...remotePatch } = patch;

    commit(
      (s) => {
        Object.assign(s.user, patch);
        if (patch.waterGoalMl) s.water.goalMl = patch.waterGoalMl;
      },
      'PREFERENCE SAVED',
      false,
      uid && Object.keys(remotePatch).length > 0
        ? { forward: [{ userId: uid, type: 'profile_update', payload: remotePatch }] }
        : undefined,
    );
  },

  setBooksGoal(goal: number) {
    const rounded = Math.max(1, Math.round(goal));
    const uid = activeUserId;
    commit(
      (s) => {
        s.books.goalThisYear = rounded;
      },
      'READING GOAL SAVED',
      false,
      uid ? { forward: [{ userId: uid, type: 'profile_update', payload: { booksGoalThisYear: rounded } }] } : undefined,
    );
  },

  async uploadAvatar(asset: { uri: string; mimeType?: string | null; fileSize?: number | null; base64?: string | null }): Promise<void> {
    if (!activeUserId || !isSupabaseConfigured()) {
      throw new AppError('SIGN IN WITH AN ACTIVE CONNECTION TO UPLOAD PROFILE PICTURE.', 'auth', { retryable: false });
    }
    const { path, signedUrl } = await profileService.uploadAvatar(activeUserId, asset, state.user.avatarPath);
    commit(
      (s) => {
        s.user.avatarPath = path;
        s.user.avatarUrl = signedUrl ?? asset.uri;
      },
      'PROFILE PICTURE SAVED',
      false,
    );
  },

  async removeAvatar(): Promise<void> {
    if (!activeUserId || !isSupabaseConfigured()) {
      throw new AppError('SIGN IN WITH AN ACTIVE CONNECTION TO REMOVE PROFILE PICTURE.', 'auth', { retryable: false });
    }
    await profileService.removeAvatar(activeUserId, state.user.avatarPath);
    commit(
      (s) => {
        s.user.avatarPath = null;
        s.user.avatarUrl = null;
      },
      'PROFILE PICTURE REMOVED',
      false,
    );
  },

  toggleModule(key: ModuleKey) {
    const uid = activeUserId;
    const nextModules = { ...state.user.activeModules, [key]: !state.user.activeModules[key] };

    commit(
      (s) => {
        s.user.activeModules[key] = nextModules[key];
      },
      'MODULE UPDATED',
      false,
      uid ? { forward: [{ userId: uid, type: 'profile_update', payload: { activeModules: nextModules } }] } : undefined,
    );
  },

  async resetAllWithPassword(password: string): Promise<void> {
    const uid = activeUserId;
    const email = activeUserEmail;
    if (!uid || !email) {
      throw new AppError('NO AUTHENTICATED SESSION FOUND.', 'auth', { retryable: false });
    }
    await profileService.resetAllWithPassword(uid, email, password);
    await syncService.clearForUser(uid);
    await AsyncStorage.removeItem(userStorageKey(uid)).catch(() => {});
    await AsyncStorage.removeItem(LEGACY_STATE_KEY).catch(() => {});

    const next = clone(initialData);
    next.user.email = email;
    next.user.timezone = resolveTimezone();
    next.lastActiveDate = dayKey();
    state = next;
    persist(uid);
    emit();
    showToast('ALL DATA RESET');
  },

  resetAll() {
    const uid = activeUserId;
    const email = activeUserEmail;
    commit(
      (s) => {
        Object.assign(s, clone(initialData));
        if (email) s.user.email = email;
      },
      'SYSTEM RE-INITIALIZED',
      false,
      uid ? { forward: [{ userId: uid, type: 'profile_reset', payload: {} }] } : undefined,
    );
  },

  async exportData() {
    await Share.share({ title: 'promise_data_export.json', message: JSON.stringify(state, null, 2) });
  },

  // sync & migration UI controls
  async syncNow() {
    if (!activeUserId) return;
    await syncWithCloud(activeUserId, activeUserEmail);
  },

  async runLocalMigration(): Promise<void> {
    const prompt = ui.migrationPrompt;
    if (!prompt) return;
    const counts = await migrationService.migrateLocalState(prompt.userId, prompt.localState);
    setUI({ migrationPrompt: null });
    await syncWithCloud(prompt.userId, activeUserEmail);
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    showToast(`IMPORTED ${total} LOCAL RECORDS`);
  },

  async skipLocalMigration(): Promise<void> {
    const prompt = ui.migrationPrompt;
    if (!prompt) return;
    await migrationService.markSkipped(prompt.userId);
    setUI({ migrationPrompt: null });
    await syncWithCloud(prompt.userId, activeUserEmail);
  },

  // ui
  /** Opens the global Quick Log sheet, optionally straight on one form. */
  openQuickLog: (mode: QuickLogMode = 'menu') => setUI({ quickLogOpen: true, quickLogMode: mode }),
  setQuickLogMode: (mode: QuickLogMode) => setUI({ quickLogMode: mode }),
  closeQuickLog: () => setUI({ quickLogOpen: false }),
  dismissToast: () => setUI({ toast: null }),
  /** Call when the app returns to the foreground so a new day resets the daily counters. */
  rollover: () => {
    applyRollover();
    if (activeUserId) {
      void syncWithCloud(activeUserId, activeUserEmail);
    }
  },
};

// derived helpers
export function completionRate(s: AppState): number {
  const total = s.tasks.length + s.habits.length;
  if (total === 0) return 0;
  return (s.tasks.filter((t) => t.completed).length + s.habits.filter((h) => h.doneToday).length) / total;
}

export function formatNumber(n: number): string {
  return Math.round(n).toLocaleString('en-IN');
}

export function formatMoney(n: number, currency = '₹'): string {
  return `${currency}${formatNumber(n)}`;
}

export function todayLabel(d = new Date()): string {
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase();
}
