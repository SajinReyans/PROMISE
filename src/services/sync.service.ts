import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppError, isNetworkError, isSessionExpiredError, normalizeSupabaseError } from '../lib/errors';
import { isSupabaseConfigured } from '../lib/supabase';
import { ModuleKey, Priority, User, WorkoutSplitDay } from '../types/app';
import { booksService } from './books.service';
import { expensesService } from './expenses.service';
import { fitnessService } from './fitness.service';
import { habitsService } from './habits.service';
import { profileService } from './profile.service';
import { sleepService } from './sleep.service';
import { tasksService } from './tasks.service';
import { waterService } from './water.service';

const QUEUE_KEY = 'promise_sync_queue_v1';

export type SyncStatusKind = 'idle' | 'syncing' | 'offline' | 'error';

export interface SyncStatusState {
  status: SyncStatusKind;
  pendingCount: number;
  lastSyncedAt: string | null;
  lastError: string | null;
}

export type SyncOperation =
  | {
      id: string;
      userId: string;
      createdAt: string;
      attempts: number;
      lastError?: string;
      type: 'task_create';
      payload: { id: string; title: string; category: string; priority: Priority; dueTime: string; sortOrder: number };
    }
  | {
      id: string;
      userId: string;
      createdAt: string;
      attempts: number;
      lastError?: string;
      type: 'task_toggle';
      payload: { id: string; completed: boolean };
    }
  | {
      id: string;
      userId: string;
      createdAt: string;
      attempts: number;
      lastError?: string;
      type: 'task_delete';
      payload: { id: string };
    }
  | {
      id: string;
      userId: string;
      createdAt: string;
      attempts: number;
      lastError?: string;
      type: 'habit_create';
      payload: { id: string; title: string; category: string };
    }
  | {
      id: string;
      userId: string;
      createdAt: string;
      attempts: number;
      lastError?: string;
      type: 'habit_update';
      payload: { id: string; title: string; category: string };
    }
  | {
      id: string;
      userId: string;
      createdAt: string;
      attempts: number;
      lastError?: string;
      type: 'habit_toggle';
      payload: { habitId: string; localDate: string; done: boolean; todayDate?: string };
    }
  | {
      id: string;
      userId: string;
      createdAt: string;
      attempts: number;
      lastError?: string;
      type: 'habit_delete';
      payload: { id: string };
    }
  | {
      id: string;
      userId: string;
      createdAt: string;
      attempts: number;
      lastError?: string;
      type: 'water_log';
      payload: { id: string; amountMl: number; localDate: string; loggedAt: string };
    }
  | {
      id: string;
      userId: string;
      createdAt: string;
      attempts: number;
      lastError?: string;
      type: 'water_delete';
      payload: { id: string };
    }
  | {
      id: string;
      userId: string;
      createdAt: string;
      attempts: number;
      lastError?: string;
      type: 'fitness_log_set';
      payload: { id: string; exerciseName: string; loadKg: number; reps: number; localDate: string; loggedAt: string };
    }
  | {
      id: string;
      userId: string;
      createdAt: string;
      attempts: number;
      lastError?: string;
      type: 'fitness_update_set';
      payload: { id: string; loadKg: number; reps: number };
    }
  | {
      id: string;
      userId: string;
      createdAt: string;
      attempts: number;
      lastError?: string;
      type: 'fitness_delete_set';
      payload: { id: string };
    }
  | {
      id: string;
      userId: string;
      createdAt: string;
      attempts: number;
      lastError?: string;
      type: 'fitness_set_next_session';
      payload: { nextSession: string };
    }
  | {
      id: string;
      userId: string;
      createdAt: string;
      attempts: number;
      lastError?: string;
      type: 'fitness_save_split';
      payload: { days: WorkoutSplitDay[] };
    }
  | {
      id: string;
      userId: string;
      createdAt: string;
      attempts: number;
      lastError?: string;
      type: 'expense_add';
      payload: { id: string; amount: number; desc: string; categoryName: string; localDate: string; occurredAt: string };
    }
  | {
      id: string;
      userId: string;
      createdAt: string;
      attempts: number;
      lastError?: string;
      type: 'expense_delete';
      payload: { id: string };
    }
  | {
      id: string;
      userId: string;
      createdAt: string;
      attempts: number;
      lastError?: string;
      type: 'expense_set_budget';
      payload: { yearMonth: string; amount: number };
    }
  | {
      id: string;
      userId: string;
      createdAt: string;
      attempts: number;
      lastError?: string;
      type: 'book_add';
      payload: { id: string; title: string; author: string; pages: number; shelfOrder: number };
    }
  | {
      id: string;
      userId: string;
      createdAt: string;
      attempts: number;
      lastError?: string;
      type: 'book_update_pages';
      payload: { bookId: string; currentPage: number };
    }
  | {
      id: string;
      userId: string;
      createdAt: string;
      attempts: number;
      lastError?: string;
      type: 'book_start';
      payload: { bookId: string; title: string; author: string; totalPages: number; startedDate: string; fromExisting: boolean };
    }
  | {
      id: string;
      userId: string;
      createdAt: string;
      attempts: number;
      lastError?: string;
      type: 'book_finish';
      payload: { bookId: string; completedAt: string };
    }
  | {
      id: string;
      userId: string;
      createdAt: string;
      attempts: number;
      lastError?: string;
      type: 'book_delete';
      payload: { bookId: string };
    }
  | {
      id: string;
      userId: string;
      createdAt: string;
      attempts: number;
      lastError?: string;
      type: 'sleep_log';
      payload: { id: string; localDate: string; bedMinutes: number; wakeMinutes: number; durationHours: number; sleepScore: number };
    }
  | {
      id: string;
      userId: string;
      createdAt: string;
      attempts: number;
      lastError?: string;
      type: 'sleep_update';
      payload: { id: string; localDate: string; bedMinutes: number; wakeMinutes: number; durationHours: number; sleepScore: number };
    }
  | {
      id: string;
      userId: string;
      createdAt: string;
      attempts: number;
      lastError?: string;
      type: 'sleep_delete';
      payload: { id: string };
    }
  | {
      id: string;
      userId: string;
      createdAt: string;
      attempts: number;
      lastError?: string;
      type: 'profile_update';
      payload: Partial<Omit<User, 'email' | 'avatarUrl'>> & {
        lastActiveDate?: string;
        activeModules?: Record<ModuleKey, boolean>;
        booksGoalThisYear?: number;
      };
    }
  | {
      id: string;
      userId: string;
      createdAt: string;
      attempts: number;
      lastError?: string;
      type: 'profile_reset';
      payload: Record<string, never>;
    };

export type NewSyncOp = SyncOperation extends infer T
  ? T extends { id: string; userId: string; createdAt: string; attempts: number; lastError?: string }
    ? Omit<T, 'id' | 'createdAt' | 'attempts' | 'lastError'>
    : never
  : never;

let queueCache: SyncOperation[] | null = null;
let flushing: Promise<{ synced: number; failed: number }> | null = null;
const statusListeners = new Set<(s: SyncStatusState) => void>();
let currentStatus: SyncStatusState = {
  status: 'idle',
  pendingCount: 0,
  lastSyncedAt: null,
  lastError: null,
};

function emitStatus(patch: Partial<SyncStatusState>) {
  currentStatus = { ...currentStatus, ...patch };
  statusListeners.forEach((l) => l(currentStatus));
}

async function readQueue(): Promise<SyncOperation[]> {
  if (queueCache) return queueCache;
  try {
    const raw = await AsyncStorage.getItem(QUEUE_KEY);
    queueCache = raw ? (JSON.parse(raw) as SyncOperation[]) : [];
  } catch {
    queueCache = [];
  }
  return queueCache;
}

async function writeQueue(items: SyncOperation[]): Promise<void> {
  queueCache = items;
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(items)).catch(() => {});
}

function coalesceQueue(items: SyncOperation[], nextOp: SyncOperation): SyncOperation[] {
  const list = [...items];

  // If resetting all data, drop older queued ops for the same user
  if (nextOp.type === 'profile_reset') {
    const others = list.filter((op) => op.userId !== nextOp.userId);
    others.push(nextOp);
    return others;
  }

  // Merge consecutive profile updates for the same user
  if (nextOp.type === 'profile_update') {
    const idx = list.findIndex((op) => op.userId === nextOp.userId && op.type === 'profile_update');
    if (idx >= 0) {
      const prev = list[idx] as Extract<SyncOperation, { type: 'profile_update' }>;
      list[idx] = {
        ...prev,
        payload: { ...prev.payload, ...nextOp.payload },
        createdAt: nextOp.createdAt,
      };
      return list;
    }
  }

  // Coalesce consecutive workout split saves for the same user
  if (nextOp.type === 'fitness_save_split') {
    const idx = list.findIndex((op) => op.userId === nextOp.userId && op.type === 'fitness_save_split');
    if (idx >= 0) {
      list[idx] = nextOp;
      return list;
    }
  }

  // Coalesce consecutive book page updates for the same book
  if (nextOp.type === 'book_update_pages') {
    const idx = list.findIndex(
      (op) => op.userId === nextOp.userId && op.type === 'book_update_pages' && op.payload.bookId === nextOp.payload.bookId,
    );
    if (idx >= 0) {
      list[idx] = nextOp;
      return list;
    }
  }

  // Cancel out un-synced create + delete pairs safely
  const cancelMap: Partial<Record<SyncOperation['type'], SyncOperation['type']>> = {
    task_delete: 'task_create',
    habit_delete: 'habit_create',
    water_delete: 'water_log',
    fitness_delete_set: 'fitness_log_set',
    expense_delete: 'expense_add',
    book_delete: 'book_add',
    sleep_delete: 'sleep_log',
  };
  const createType = cancelMap[nextOp.type];
  if (createType) {
    const targetId = 'id' in nextOp.payload ? nextOp.payload.id : 'bookId' in nextOp.payload ? nextOp.payload.bookId : undefined;
    if (targetId) {
      const createIdx = list.findIndex((op) => {
        if (op.userId !== nextOp.userId || op.type !== createType) return false;
        const opId = 'id' in op.payload ? op.payload.id : 'bookId' in op.payload ? op.payload.bookId : undefined;
        return opId === targetId;
      });
      if (createIdx >= 0) {
        return list.filter((op) => {
          if (op.userId !== nextOp.userId) return true;
          const opId =
            'id' in op.payload
              ? op.payload.id
              : 'habitId' in op.payload
                ? op.payload.habitId
                : 'bookId' in op.payload
                  ? op.payload.bookId
                  : undefined;
          return opId !== targetId;
        });
      }
    }
  }

  list.push(nextOp);
  return list;
}

async function executeOperation(op: SyncOperation): Promise<void> {
  const { userId } = op;
  switch (op.type) {
    case 'task_create':
      await tasksService.create(userId, op.payload);
      return;
    case 'task_toggle':
      await tasksService.toggle(userId, op.payload.id, op.payload.completed);
      return;
    case 'task_delete':
      await tasksService.remove(userId, op.payload.id);
      return;
    case 'habit_create':
      await habitsService.create(userId, op.payload);
      return;
    case 'habit_update':
      await habitsService.update(userId, op.payload.id, op.payload);
      return;
    case 'habit_toggle':
      await habitsService.toggle(op.payload.habitId, op.payload.localDate, op.payload.done, op.payload.todayDate);
      return;
    case 'habit_delete':
      await habitsService.remove(userId, op.payload.id);
      return;
    case 'water_log':
      await waterService.log(userId, op.payload);
      return;
    case 'water_delete':
      await waterService.remove(userId, op.payload.id);
      return;
    case 'fitness_log_set':
      await fitnessService.logSet(op.payload);
      return;
    case 'fitness_update_set':
      await fitnessService.updateSet(op.payload.id, op.payload.loadKg, op.payload.reps);
      return;
    case 'fitness_delete_set':
      await fitnessService.deleteSet(op.payload.id);
      return;
    case 'fitness_set_next_session':
      await fitnessService.setNextSession(userId, op.payload.nextSession);
      return;
    case 'fitness_save_split':
      await fitnessService.saveSplit(op.payload.days);
      return;
    case 'expense_add':
      await expensesService.addTransaction(userId, op.payload);
      return;
    case 'expense_delete':
      await expensesService.removeTransaction(userId, op.payload.id);
      return;
    case 'expense_set_budget':
      await expensesService.setMonthBudget(userId, op.payload.yearMonth, op.payload.amount);
      return;
    case 'book_add':
      await booksService.addToShelf(userId, op.payload);
      return;
    case 'book_update_pages':
      await booksService.updatePages(userId, op.payload.bookId, op.payload.currentPage);
      return;
    case 'book_start':
      await booksService.startBook(op.payload);
      return;
    case 'book_finish':
      await booksService.finishBook(op.payload.bookId, op.payload.completedAt);
      return;
    case 'book_delete':
      await booksService.remove(userId, op.payload.bookId);
      return;
    case 'sleep_log':
      await sleepService.log(userId, op.payload);
      return;
    case 'sleep_update':
      await sleepService.update(userId, op.payload);
      return;
    case 'sleep_delete':
      await sleepService.remove(userId, op.payload.id);
      return;
    case 'profile_update':
      await profileService.updateProfile(userId, op.payload);
      return;
    case 'profile_reset':
      await profileService.resetAll();
      return;
  }
}

export const syncService = {
  getStatus(): SyncStatusState {
    return currentStatus;
  },

  subscribeStatus(listener: (s: SyncStatusState) => void): () => void {
    statusListeners.add(listener);
    listener(currentStatus);
    return () => {
      statusListeners.delete(listener);
    };
  },

  async getPendingCount(userId?: string): Promise<number> {
    const q = await readQueue();
    return userId ? q.filter((op) => op.userId === userId).length : q.length;
  },

  async enqueue(opInput: NewSyncOp): Promise<void> {
    const q = await readQueue();
    const op: SyncOperation = {
      ...opInput,
      id: `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      createdAt: new Date().toISOString(),
      attempts: 0,
    } as SyncOperation;

    const next = coalesceQueue(q, op);
    await writeQueue(next);
    const pendingCount = next.filter((item) => item.userId === opInput.userId).length;
    emitStatus({ pendingCount });
  },

  async flush(userId: string): Promise<{ synced: number; failed: number }> {
    if (!isSupabaseConfigured()) {
      const pendingCount = await this.getPendingCount(userId);
      emitStatus({ status: 'offline', pendingCount });
      return { synced: 0, failed: pendingCount };
    }
    if (flushing) return flushing;

    flushing = (async () => {
      const initialQueue = await readQueue();
      const userOps = initialQueue.filter((op) => op.userId === userId);
      if (userOps.length === 0) {
        emitStatus({
          status: 'idle',
          pendingCount: 0,
          lastSyncedAt: currentStatus.lastSyncedAt ?? new Date().toISOString(),
          lastError: null,
        });
        return { synced: 0, failed: 0 };
      }

      emitStatus({ status: 'syncing', pendingCount: userOps.length, lastError: null });

      let synced = 0;
      let failed = 0;
      let workingQueue = [...initialQueue];

      for (const op of userOps) {
        try {
          await executeOperation(op);
          workingQueue = workingQueue.filter((item) => item.id !== op.id);
          await writeQueue(workingQueue);
          synced += 1;
          emitStatus({
            pendingCount: workingQueue.filter((item) => item.userId === userId).length,
          });
        } catch (err) {
          const appErr = err instanceof AppError ? err : normalizeSupabaseError(err);
          failed += 1;
          const idx = workingQueue.findIndex((item) => item.id === op.id);
          if (idx >= 0) {
            workingQueue[idx] = {
              ...workingQueue[idx],
              attempts: workingQueue[idx].attempts + 1,
              lastError: appErr.message,
            };
            await writeQueue(workingQueue);
          }

          if (isSessionExpiredError(err)) {
            emitStatus({
              status: 'error',
              pendingCount: workingQueue.filter((item) => item.userId === userId).length,
              lastError: appErr.message,
            });
            break;
          }

          if (isNetworkError(err)) {
            emitStatus({
              status: 'offline',
              pendingCount: workingQueue.filter((item) => item.userId === userId).length,
              lastError: 'OFFLINE — PENDING OPERATIONS WILL SYNC AUTOMATICALLY.',
            });
            break;
          }

          emitStatus({
            status: 'error',
            pendingCount: workingQueue.filter((item) => item.userId === userId).length,
            lastError: appErr.message,
          });
          break;
        }
      }

      const remaining = workingQueue.filter((item) => item.userId === userId).length;
      if (remaining === 0) {
        emitStatus({
          status: 'idle',
          pendingCount: 0,
          lastSyncedAt: new Date().toISOString(),
          lastError: null,
        });
      }

      return { synced, failed };
    })();

    try {
      return await flushing;
    } finally {
      flushing = null;
    }
  },

  async clearForUser(userId: string): Promise<void> {
    const q = await readQueue();
    const filtered = q.filter((op) => op.userId !== userId);
    await writeQueue(filtered);
    emitStatus({ pendingCount: 0, status: 'idle', lastError: null });
  },
};
