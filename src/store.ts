import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { Share } from 'react-native';

export type Priority = 'HIGH' | 'MEDIUM' | 'LOW';
export type ModuleKey = 'tasks' | 'habits' | 'fitness' | 'expenses' | 'books' | 'water' | 'sleep';

export interface User {
  name: string;
  email: string;
  timezone: string;
  currency: string;
  waterGoalMl: number;
  sleepGoalHours: number;
  reducedMotion: boolean;
  activeModules: Record<ModuleKey, boolean>;
}

export interface Task {
  id: string;
  title: string;
  category: string;
  priority: Priority;
  dueTime: string;
  completed: boolean;
}

export interface Habit {
  id: string;
  title: string;
  streak: number;
  bestStreak: number;
  doneToday: boolean;
  category: string;
}

export interface WaterLog {
  time: string;
  amount: number;
}

export interface Exercise {
  name: string;
  sets: string;
  topWeight: string;
  pr: string;
}

export interface WorkoutSet {
  id: string;
  exercise: string;
  loadKg: number;
  reps: number;
  time: string;
  date: string;
}

export interface ExpenseCategory {
  name: string;
  spent: number;
  budget: number;
}

export interface Transaction {
  id: string;
  desc: string;
  amount: number;
  category: string;
  time: string;
}

export interface Book {
  title: string;
  author: string;
  pages: number;
  status: 'COMPLETED' | 'PLANNED' | 'READING';
}

export interface CurrentBook {
  title: string;
  author: string;
  currentPage: number;
  totalPages: number;
  startedDate: string;
}

export interface SleepNight {
  day: string;
  hours: number;
}

export interface AppState {
  /** Local YYYY-MM-DD of the last time the app was open; drives the daily, weekly and monthly resets. */
  lastActiveDate: string;
  user: User;
  tasks: Task[];
  habits: Habit[];
  water: { currentMl: number; goalMl: number; logs: WaterLog[] };
  fitness: {
    lastWorkout: string;
    nextSession: string;
    weekSessions: number;
    weekGoal: number;
    recentExercises: Exercise[];
    sets: WorkoutSet[];
  };
  expenses: {
    monthBudget: number;
    monthSpent: number;
    todaySpent: number;
    categories: ExpenseCategory[];
    transactions: Transaction[];
  };
  books: {
    currentlyReading: CurrentBook | null;
    readThisYear: number;
    goalThisYear: number;
    shelf: Book[];
  };
  sleep: {
    lastNightDuration: string;
    sleepScore: number;
    bedTime: string;
    wakeTime: string;
    weeklyAverage: string;
    history: SleepNight[];
  };
}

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
    activeModules: { tasks: true, habits: true, fitness: true, expenses: true, books: true, water: true, sleep: true },
  },
  tasks: [],
  habits: [],
  water: { currentMl: 0, goalMl: 2500, logs: [] },
  fitness: { lastWorkout: '', nextSession: '', weekSessions: 0, weekGoal: 4, recentExercises: [], sets: [] },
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

export type QuickLogMode = 'menu' | 'task' | 'expense' | 'set';

export interface UIState {
  hydrated: boolean;
  quickLogOpen: boolean;
  quickLogMode: QuickLogMode;
  toast: ToastState | null;
}

const KEY = 'promise_state_v2';
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

let state: AppState = clone(initialData);
let ui: UIState = { hydrated: false, quickLogOpen: false, quickLogMode: 'menu', toast: null };
let toastSeq = 0;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());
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

function persist() {
  AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
}

export async function hydrate() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) state = { ...clone(initialData), ...(JSON.parse(raw) as Partial<AppState>) };
  } catch {
    // keep the empty state
  }
  applyRollover();
  setUI({ hydrated: true });
}

const pad = (n: number) => String(n).padStart(2, '0');
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const weekKey = (key: string) => {
  const d = new Date(`${key}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // back to Monday
  return dayKey(d);
};

/** Resets the per-day, per-week, per-month and per-year counters when the date has moved on. */
function rollover(s: AppState, today: string) {
  const last = s.lastActiveDate;
  if (last === today) return false;
  if (last) {
    const yesterday = dayKey(new Date(Date.now() - 86400000));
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
  if (rollover(next, dayKey())) {
    state = next;
    persist();
    emit();
  }
}

/** Accepts 23:15, 7:05, 11:15 PM or 7.05 am. Returns minutes after midnight, or null. */
export function parseClock(text: string): number | null {
  const m = text.trim().toUpperCase().match(/^(\d{1,2})[:.](\d{2})\s*(AM|PM)?$/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  if (min > 59) return null;
  if (m[3]) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (m[3] === 'PM' ? 12 : 0);
  } else if (h > 23) return null;
  return h * 60 + min;
}

const clock12 = (mins: number) => {
  const h = Math.floor(mins / 60);
  return `${pad(((h + 11) % 12) + 1)}:${pad(mins % 60)} ${h < 12 ? 'AM' : 'PM'}`;
};
const duration = (hours: number) => `${Math.floor(hours)}H ${pad(Math.round((hours % 1) * 60) % 60)}M`;
const shortDate = (d = new Date()) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase();

function showToast(message: string, undo?: () => void) {
  setUI({ toast: { id: ++toastSeq, message, undo } });
}

/** Apply a change. With a message, shows a toast; undoable restores the state from before the change. */
function commit(mutate: (draft: AppState) => void, message?: string, undoable = true) {
  const prev = state;
  const next = clone(state);
  mutate(next);
  state = next;
  persist();
  emit();
  if (message) {
    showToast(
      message,
      undoable
        ? () => {
            state = prev;
            persist();
            setUI({ toast: null });
          }
        : undefined,
    );
  }
}

const nowTime = () =>
  new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }).toUpperCase();
const newId = (p: string) => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const actions = {
  // tasks
  addTask(input: { title: string; category: string; priority: Priority; dueTime?: string }) {
    commit((s) => {
      s.tasks.unshift({
        id: newId('t'),
        title: input.title.trim().toUpperCase(),
        category: input.category,
        priority: input.priority,
        dueTime: input.dueTime?.trim().toUpperCase() || 'TODAY',
        completed: false,
      });
    }, 'TASK RECORDED');
  },
  toggleTask(id: string) {
    const done = !state.tasks.find((t) => t.id === id)?.completed;
    commit((s) => {
      const t = s.tasks.find((x) => x.id === id);
      if (t) t.completed = !t.completed;
    }, done ? 'TASK FULFILLED' : 'TASK REOPENED');
  },
  deleteTask(id: string) {
    commit((s) => {
      s.tasks = s.tasks.filter((t) => t.id !== id);
    }, 'TASK REMOVED');
  },

  // habits
  addHabit(input: { title: string; category: string }) {
    commit((s) => {
      s.habits.push({ id: newId('h'), title: input.title.trim().toUpperCase(), category: input.category, streak: 0, bestStreak: 0, doneToday: false });
    }, 'HABIT ADDED');
  },
  toggleHabit(id: string) {
    const willBeDone = !state.habits.find((h) => h.id === id)?.doneToday;
    commit((s) => {
      const h = s.habits.find((x) => x.id === id);
      if (!h) return;
      h.doneToday = !h.doneToday;
      if (h.doneToday) {
        h.streak += 1;
        h.bestStreak = Math.max(h.bestStreak, h.streak);
      } else {
        h.streak = Math.max(0, h.streak - 1);
      }
    }, willBeDone ? 'HABIT STREAK REINFORCED' : 'HABIT UNCHECKED');
  },
  deleteHabit(id: string) {
    commit((s) => {
      s.habits = s.habits.filter((h) => h.id !== id);
    }, 'HABIT REMOVED');
  },

  // water
  logWater(amountMl: number) {
    commit((s) => {
      s.water.currentMl += amountMl;
      s.water.logs.unshift({ time: nowTime(), amount: amountMl });
    }, `+${amountMl}ML WATER RECORDED`);
  },

  // expenses
  addExpense(input: { amount: number; desc: string; category: string }) {
    const amt = Math.max(0, input.amount);
    commit((s) => {
      s.expenses.transactions.unshift({ id: newId('e'), desc: input.desc.trim().toUpperCase(), amount: amt, category: input.category, time: `${shortDate()}, ${nowTime()}` });
      s.expenses.monthSpent += amt;
      s.expenses.todaySpent += amt;
      const cat = s.expenses.categories.find((c) => c.name === input.category);
      if (cat) cat.spent += amt;
    }, `${state.user.currency}${formatNumber(amt)} LOGGED`);
  },
  setBudget(amount: number) {
    commit((s) => {
      s.expenses.monthBudget = Math.max(0, Math.round(amount));
    }, 'BUDGET SAVED', false);
  },

  // fitness
  /** Records a set. The first set of a day counts as a session; the exercise joins the tracker list. */
  logSet(input: { exercise: string; loadKg: number; reps: number }) {
    const name = input.exercise.trim().toUpperCase();
    commit((s) => {
      const today = dayKey();
      if (!s.fitness.sets.some((x) => x.date === today)) s.fitness.weekSessions += 1;
      s.fitness.sets.unshift({ id: newId('w'), exercise: name, loadKg: input.loadKg, reps: input.reps, time: nowTime(), date: today });
      s.fitness.lastWorkout = name;
      const setsToday = s.fitness.sets.filter((x) => x.exercise === name).length;
      const ex = s.fitness.recentExercises.find((e) => e.name === name);
      const top = `${input.loadKg} KG x ${input.reps} REPS`;
      if (ex) {
        ex.sets = `${setsToday} SET${setsToday === 1 ? '' : 'S'}`;
        ex.topWeight = top;
        if (input.loadKg > (parseFloat(ex.pr) || 0)) ex.pr = `${input.loadKg} KG`;
      } else {
        s.fitness.recentExercises.unshift({ name, sets: '1 SET', topWeight: top, pr: `${input.loadKg} KG` });
      }
    }, `SET RECORDED: ${name} ${input.loadKg}KG x ${input.reps}`);
  },
  setNextSession(text: string) {
    commit((s) => {
      s.fitness.nextSession = text.trim().toUpperCase();
    }, 'SESSION PLANNED', false);
  },

  // books
  updateBookPages(delta: number) {
    const b = state.books.currentlyReading;
    if (!b) return;
    const page = Math.min(b.totalPages, Math.max(0, b.currentPage + delta));
    commit((s) => {
      if (s.books.currentlyReading) s.books.currentlyReading.currentPage = page;
    }, `PAGE ${page} OF ${b.totalPages} SAVED`, false);
  },
  addBook(input: { title: string; author: string; pages: number }) {
    commit((s) => {
      s.books.shelf.push({ title: input.title.trim().toUpperCase(), author: input.author.trim().toUpperCase(), pages: input.pages, status: 'PLANNED' });
    }, 'BOOK ADDED TO SHELF');
  },
  /** Puts a new book on the desk. A book already being read goes back to the shelf as planned. */
  startReading(input: { title: string; author: string; totalPages: number }) {
    commit((s) => {
      const cur = s.books.currentlyReading;
      if (cur) s.books.shelf.unshift({ title: cur.title, author: cur.author, pages: cur.totalPages, status: 'PLANNED' });
      s.books.currentlyReading = {
        title: input.title.trim().toUpperCase(),
        author: input.author.trim().toUpperCase(),
        currentPage: 0,
        totalPages: Math.max(1, Math.round(input.totalPages)),
        startedDate: shortDate(),
      };
    }, 'NOW READING');
  },
  startFromShelf(index: number) {
    commit((s) => {
      const [book] = s.books.shelf.splice(index, 1);
      if (!book) return;
      const cur = s.books.currentlyReading;
      if (cur) s.books.shelf.unshift({ title: cur.title, author: cur.author, pages: cur.totalPages, status: 'PLANNED' });
      s.books.currentlyReading = { title: book.title, author: book.author, currentPage: 0, totalPages: Math.max(1, book.pages), startedDate: shortDate() };
    }, 'NOW READING');
  },
  finishBook() {
    commit((s) => {
      const cur = s.books.currentlyReading;
      if (!cur) return;
      s.books.shelf.unshift({ title: cur.title, author: cur.author, pages: cur.totalPages, status: 'COMPLETED' });
      s.books.readThisYear += 1;
      s.books.currentlyReading = null;
    }, 'BOOK FINISHED');
  },

  // sleep
  /** bed and wake as clock text (see parseClock). Returns false when either time is unreadable or they match. */
  logSleep(input: { bed: string; wake: string }): boolean {
    const bed = parseClock(input.bed);
    const wake = parseClock(input.wake);
    if (bed === null || wake === null || bed === wake) return false;
    const hours = (((wake - bed) % 1440) + 1440) % 1440 / 60;
    commit((s) => {
      const sl = s.sleep;
      sl.history.push({ day: new Date().toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase(), hours: Math.round(hours * 10) / 10 });
      sl.history = sl.history.slice(-7);
      sl.lastNightDuration = duration(hours);
      sl.bedTime = clock12(bed);
      sl.wakeTime = clock12(wake);
      sl.weeklyAverage = duration(sl.history.reduce((a, n) => a + n.hours, 0) / sl.history.length);
      // Percent of the user's sleep goal reached, capped at 100. Not a clinical score.
      sl.sleepScore = Math.round(Math.min(1, hours / s.user.sleepGoalHours) * 100);
    }, `SLEEP LOGGED: ${duration(hours)}`);
    return true;
  },

  // profile
  updateUser(patch: Partial<Omit<User, 'activeModules'>>) {
    commit((s) => {
      Object.assign(s.user, patch);
      if (patch.waterGoalMl) s.water.goalMl = patch.waterGoalMl;
    }, 'PREFERENCE SAVED', false);
  },
  toggleModule(key: ModuleKey) {
    commit((s) => {
      s.user.activeModules[key] = !s.user.activeModules[key];
    }, 'MODULE UPDATED', false);
  },
  resetAll() {
    commit((s) => {
      Object.assign(s, clone(initialData));
    }, 'SYSTEM RE-INITIALIZED', false);
  },
  async exportData() {
    await Share.share({ title: 'promise_data_export.json', message: JSON.stringify(state, null, 2) });
  },

  // ui
  /** Opens the global Quick Log sheet, optionally straight on one form. */
  openQuickLog: (mode: QuickLogMode = 'menu') => setUI({ quickLogOpen: true, quickLogMode: mode }),
  setQuickLogMode: (mode: QuickLogMode) => setUI({ quickLogMode: mode }),
  closeQuickLog: () => setUI({ quickLogOpen: false }),
  dismissToast: () => setUI({ toast: null }),
  /** Call when the app returns to the foreground so a new day resets the daily counters. */
  rollover: applyRollover,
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
