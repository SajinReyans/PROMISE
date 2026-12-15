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
  avatarPath?: string | null;
  avatarUrl?: string | null;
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
  id?: string;
  time: string;
  amount: number;
}

export interface Exercise {
  id?: string;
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
  loggedAt?: string;
}

export interface WorkoutSplitExercise {
  id: string;
  exerciseName: string;
  targetSets: number;
  targetReps: number;
  sortOrder: number;
}

export interface WorkoutSplitDay {
  id?: string;
  dayOfWeek: number; // 0 = Monday .. 6 = Sunday
  workoutName: string;
  isRestDay: boolean;
  exercises: WorkoutSplitExercise[];
}

export interface ExpenseCategory {
  id?: string;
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
  id?: string;
  title: string;
  author: string;
  pages: number;
  currentPage?: number;
  status: 'COMPLETED' | 'PLANNED' | 'READING';
}

export interface CurrentBook {
  id?: string;
  title: string;
  author: string;
  currentPage: number;
  totalPages: number;
  startedDate: string;
}

export interface SleepNight {
  id?: string;
  day: string;
  hours: number;
  date?: string;
  bedMinutes?: number;
  wakeMinutes?: number;
  score?: number;
}

export interface AppState {
  /** Local YYYY-MM-DD of the last time the app was open; drives the daily, weekly and monthly resets. */
  lastActiveDate: string;
  user: User;
  tasks: Task[];
  habits: Habit[];
  /** Map of habitId -> YYYY-MM-DD completion dates backed by habit_logs. */
  habitHistory?: Record<string, string[]>;
  water: { currentMl: number; goalMl: number; logs: WaterLog[] };
  fitness: {
    lastWorkout: string;
    nextSession: string;
    weekSessions: number;
    weekGoal: number;
    recentExercises: Exercise[];
    sets: WorkoutSet[];
    /** Historical sets across weeks/months used for analytics and editing. */
    allSets?: WorkoutSet[];
    /** Custom 7-day workout split (Monday=0 .. Sunday=6). */
    split?: WorkoutSplitDay[];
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
