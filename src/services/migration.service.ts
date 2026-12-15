import AsyncStorage from '@react-native-async-storage/async-storage';
import { dayKey } from '../lib/dates';
import { normalizeSupabaseError } from '../lib/errors';
import { getSupabaseClient } from '../lib/supabase';
import { AppState } from '../types/app';
import { Json } from '../types/database';

export const LEGACY_STATE_KEY = 'promise_state_v2';
const MIGRATION_STATUS_KEY = 'promise_migration_status_v1';

export interface MigrationRecord {
  status: 'completed' | 'skipped';
  updatedAt: string;
  counts?: Record<string, number>;
}

export type MigrationSummary = {
  tasks: number;
  habits: number;
  waterLogs: number;
  workoutSets: number;
  transactions: number;
  books: number;
  sleepNights: number;
  hasProfileName: boolean;
};

export function summarizeLocalState(s: AppState): MigrationSummary {
  return {
    tasks: s.tasks.length,
    habits: s.habits.length,
    waterLogs: s.water.logs.length,
    workoutSets: s.fitness.sets.length + s.fitness.recentExercises.length,
    transactions: s.expenses.transactions.length,
    books: (s.books.currentlyReading ? 1 : 0) + s.books.shelf.length,
    sleepNights: s.sleep.history.length,
    hasProfileName: Boolean(s.user.name.trim()),
  };
}

export function hasMeaningfulLocalData(s: AppState | null): boolean {
  if (!s) return false;
  return Boolean(
    s.user.name.trim() ||
      s.tasks.length > 0 ||
      s.habits.length > 0 ||
      s.water.currentMl > 0 ||
      s.water.logs.length > 0 ||
      s.fitness.sets.length > 0 ||
      s.fitness.recentExercises.length > 0 ||
      s.fitness.nextSession.trim() ||
      s.expenses.monthBudget > 0 ||
      s.expenses.transactions.length > 0 ||
      s.books.currentlyReading !== null ||
      s.books.shelf.length > 0 ||
      s.sleep.history.length > 0,
  );
}

async function readMigrationMap(): Promise<Record<string, MigrationRecord>> {
  try {
    const raw = await AsyncStorage.getItem(MIGRATION_STATUS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, MigrationRecord>) : {};
  } catch {
    return {};
  }
}

async function writeMigrationRecord(userId: string, record: MigrationRecord): Promise<void> {
  const map = await readMigrationMap();
  map[userId] = record;
  await AsyncStorage.setItem(MIGRATION_STATUS_KEY, JSON.stringify(map));
}

export const migrationService = {
  async readLegacyLocalState(): Promise<AppState | null> {
    try {
      const raw = await AsyncStorage.getItem(LEGACY_STATE_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as AppState;
    } catch {
      return null;
    }
  },

  async getStatusForUser(userId: string): Promise<MigrationRecord | null> {
    const map = await readMigrationMap();
    return map[userId] ?? null;
  },

  async checkNeedsMigration(userId: string): Promise<{ needed: boolean; summary: MigrationSummary | null; localState: AppState | null }> {
    const existing = await this.getStatusForUser(userId);
    if (existing) {
      return { needed: false, summary: null, localState: null };
    }
    const localState = await this.readLegacyLocalState();
    if (!hasMeaningfulLocalData(localState)) {
      return { needed: false, summary: null, localState: null };
    }
    return {
      needed: true,
      summary: summarizeLocalState(localState!),
      localState,
    };
  },

  async migrateLocalState(userId: string, localState: AppState): Promise<Record<string, number>> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('rpc_migrate_local_state', {
      p_payload: localState as unknown as Json,
      p_local_date: dayKey(),
    });
    if (error) throw normalizeSupabaseError(error);

    const counts = (typeof data === 'object' && data !== null ? data : {}) as Record<string, number>;
    await writeMigrationRecord(userId, {
      status: 'completed',
      updatedAt: new Date().toISOString(),
      counts,
    });
    return counts;
  },

  async markSkipped(userId: string): Promise<void> {
    await writeMigrationRecord(userId, {
      status: 'skipped',
      updatedAt: new Date().toISOString(),
    });
  },
};
