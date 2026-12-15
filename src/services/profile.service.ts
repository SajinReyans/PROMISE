import { dayKey } from '../lib/dates';
import { AppError, normalizeAuthError, normalizeSupabaseError } from '../lib/errors';
import { getSupabaseClient } from '../lib/supabase';
import { AppState, ModuleKey, User } from '../types/app';
import { ActiveModulesJson, Database, ProfileRow } from '../types/database';
import { booksService } from './books.service';
import { expensesService } from './expenses.service';
import { fitnessService } from './fitness.service';
import { habitsService } from './habits.service';
import { sleepService } from './sleep.service';
import { tasksService } from './tasks.service';
import { waterService } from './water.service';

export const AVATAR_BUCKET = 'profile-avatars';
export const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const DEFAULT_MODULES: ActiveModulesJson = {
  tasks: true,
  habits: true,
  fitness: true,
  expenses: true,
  books: true,
  water: true,
  sleep: true,
};

function decodeBase64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/^data:[^;]+;base64,/, '').replace(/\s/g, '');
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const lookup = new Uint8Array(256);
  lookup.fill(255);
  for (let i = 0; i < chars.length; i += 1) {
    lookup[chars.charCodeAt(i)] = i;
  }
  const len = clean.length;
  let padding = 0;
  if (clean.endsWith('==')) padding = 2;
  else if (clean.endsWith('=')) padding = 1;

  const byteLen = Math.floor((len * 3) / 4) - padding;
  const bytes = new Uint8Array(byteLen);
  let p = 0;
  for (let i = 0; i < len; i += 4) {
    const a = lookup[clean.charCodeAt(i)];
    const b = lookup[clean.charCodeAt(i + 1)];
    const c = lookup[clean.charCodeAt(i + 2)];
    const d = lookup[clean.charCodeAt(i + 3)];
    const n = (a << 18) | (b << 12) | ((c === 255 ? 0 : c) << 6) | (d === 255 ? 0 : d);
    if (p < byteLen) bytes[p++] = (n >> 16) & 0xff;
    if (p < byteLen) bytes[p++] = (n >> 8) & 0xff;
    if (p < byteLen) bytes[p++] = n & 0xff;
  }
  return bytes;
}

function inferMimeType(uri: string, provided?: string | null): string {
  if (provided && provided.trim()) {
    const clean = provided.trim().toLowerCase();
    return clean === 'image/jpg' ? 'image/jpeg' : clean;
  }
  const dataMatch = uri.match(/^data:(image\/[a-z0-9.+-]+);/i);
  if (dataMatch) {
    const clean = dataMatch[1].toLowerCase();
    return clean === 'image/jpg' ? 'image/jpeg' : clean;
  }
  const lower = uri.split('?')[0].toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  return '';
}

function mapProfile(
  row: ProfileRow | null,
  email: string,
  avatarUrl: string | null,
): { user: User; booksGoalThisYear: number; lastActiveDate: string } {
  if (!row) {
    return {
      user: {
        name: '',
        email,
        timezone: '',
        currency: '₹',
        waterGoalMl: 2500,
        sleepGoalHours: 8,
        reducedMotion: false,
        avatarPath: null,
        avatarUrl: null,
        activeModules: { ...DEFAULT_MODULES },
      },
      booksGoalThisYear: 12,
      lastActiveDate: dayKey(),
    };
  }
  return {
    user: {
      name: row.name,
      email,
      timezone: row.timezone,
      currency: row.currency,
      waterGoalMl: row.water_goal_ml,
      sleepGoalHours: Number(row.sleep_goal_hours),
      reducedMotion: row.reduced_motion,
      avatarPath: row.avatar_path ?? null,
      avatarUrl,
      activeModules: { ...DEFAULT_MODULES, ...(row.active_modules ?? {}) },
    },
    booksGoalThisYear: row.books_goal_this_year,
    lastActiveDate: row.last_active_date ?? dayKey(),
  };
}

export const profileService = {
  async ensureProfile(userId: string): Promise<ProfileRow | null> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
    if (error) throw normalizeSupabaseError(error);
    if (data) return data;

    const { data: inserted, error: insertErr } = await supabase
      .from('profiles')
      .upsert({ id: userId }, { onConflict: 'id' })
      .select('*')
      .single();
    if (insertErr) throw normalizeSupabaseError(insertErr);
    return inserted;
  },

  async getSignedAvatarUrl(avatarPath: string | null | undefined): Promise<string | null> {
    if (!avatarPath) return null;
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.storage.from(AVATAR_BUCKET).createSignedUrl(avatarPath, 3600);
      if (error || !data?.signedUrl) return null;
      return data.signedUrl;
    } catch {
      return null;
    }
  },

  async uploadAvatar(
    userId: string,
    asset: { uri: string; mimeType?: string | null; fileSize?: number | null; base64?: string | null },
    previousPath?: string | null,
  ): Promise<{ path: string; signedUrl: string | null }> {
    const mimeType = inferMimeType(asset.uri, asset.mimeType);
    const ext = ALLOWED_MIME_EXT[mimeType];
    if (!ext) {
      throw new AppError('UNSUPPORTED IMAGE FORMAT. USE JPEG, PNG, WEBP, OR GIF.', 'validation', { retryable: false });
    }
    if (asset.fileSize && asset.fileSize > MAX_AVATAR_BYTES) {
      throw new AppError('IMAGE MUST BE 5 MB OR SMALLER.', 'validation', { retryable: false });
    }

    let bytes: Uint8Array;
    if (asset.base64) {
      bytes = decodeBase64ToBytes(asset.base64);
    } else {
      const resp = await fetch(asset.uri);
      const buf = await resp.arrayBuffer();
      bytes = new Uint8Array(buf);
    }

    if (bytes.byteLength === 0) {
      throw new AppError('SELECTED IMAGE FILE IS EMPTY.', 'validation', { retryable: false });
    }
    if (bytes.byteLength > MAX_AVATAR_BYTES) {
      throw new AppError('IMAGE MUST BE 5 MB OR SMALLER.', 'validation', { retryable: false });
    }

    const supabase = getSupabaseClient();
    const path = `${userId}/avatar_${Date.now()}.${ext}`;
    const { error: uploadErr } = await supabase.storage.from(AVATAR_BUCKET).upload(path, bytes, {
      contentType: mimeType,
      upsert: true,
    });
    if (uploadErr) throw normalizeSupabaseError(uploadErr);

    const { error: dbErr } = await supabase.from('profiles').update({ avatar_path: path }).eq('id', userId);
    if (dbErr) {
      await supabase.storage.from(AVATAR_BUCKET).remove([path]).catch(() => {});
      throw normalizeSupabaseError(dbErr);
    }

    if (previousPath && previousPath !== path && previousPath.startsWith(`${userId}/`)) {
      await supabase.storage.from(AVATAR_BUCKET).remove([previousPath]).catch(() => {});
    }

    const signedUrl = await this.getSignedAvatarUrl(path);
    return { path, signedUrl };
  },

  async removeAvatar(userId: string, currentPath?: string | null): Promise<void> {
    const supabase = getSupabaseClient();
    const { error: dbErr } = await supabase.from('profiles').update({ avatar_path: null }).eq('id', userId);
    if (dbErr) throw normalizeSupabaseError(dbErr);

    if (currentPath && currentPath.startsWith(`${userId}/`)) {
      await supabase.storage.from(AVATAR_BUCKET).remove([currentPath]).catch(() => {});
    }
  },

  async updateProfile(
    userId: string,
    patch: Partial<Omit<User, 'email' | 'avatarUrl'>> & {
      lastActiveDate?: string;
      activeModules?: Record<ModuleKey, boolean>;
      booksGoalThisYear?: number;
    },
  ): Promise<void> {
    const supabase = getSupabaseClient();
    const updateRow: Database['public']['Tables']['profiles']['Update'] = {};
    if (patch.name !== undefined) updateRow.name = patch.name;
    if (patch.timezone !== undefined) updateRow.timezone = patch.timezone;
    if (patch.currency !== undefined) updateRow.currency = patch.currency;
    if (patch.waterGoalMl !== undefined) updateRow.water_goal_ml = patch.waterGoalMl;
    if (patch.sleepGoalHours !== undefined) updateRow.sleep_goal_hours = patch.sleepGoalHours;
    if (patch.booksGoalThisYear !== undefined) updateRow.books_goal_this_year = patch.booksGoalThisYear;
    if (patch.reducedMotion !== undefined) updateRow.reduced_motion = patch.reducedMotion;
    if (patch.avatarPath !== undefined) updateRow.avatar_path = patch.avatarPath;
    if (patch.activeModules !== undefined) updateRow.active_modules = patch.activeModules;
    if (patch.lastActiveDate !== undefined) updateRow.last_active_date = patch.lastActiveDate;

    const { error } = await supabase.from('profiles').update(updateRow).eq('id', userId);
    if (error) throw normalizeSupabaseError(error);
  },

  async resetAllWithPassword(userId: string, email: string, password: string): Promise<void> {
    if (!email || !password) {
      throw new AppError('PASSWORD IS REQUIRED TO RESET YOUR DATA.', 'validation', { retryable: false });
    }
    const supabase = getSupabaseClient();

    // 1. Reauthenticate via Supabase Auth before performing destructive reset
    const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (authErr) throw normalizeAuthError(authErr);
    if (!authData.user || authData.user.id !== userId) {
      throw new AppError('AUTHENTICATION MISMATCH. RESET CANCELLED.', 'auth', { retryable: false });
    }

    // 2. Delete user's avatar files in Storage (best-effort)
    try {
      const { data: files } = await supabase.storage.from(AVATAR_BUCKET).list(userId);
      if (files && files.length > 0) {
        const paths = files.map((f) => `${userId}/${f.name}`);
        await supabase.storage.from(AVATAR_BUCKET).remove(paths);
      }
    } catch {
      // Do not block transactional DB reset if storage listing fails
    }

    // 3. Execute transactional PostgreSQL reset RPC
    const { error } = await supabase.rpc('rpc_reset_user_data');
    if (error) throw normalizeSupabaseError(error);
  },

  async resetAll(): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.rpc('rpc_reset_user_data');
    if (error) throw normalizeSupabaseError(error);
  },

  async fetchFullState(userId: string, email: string, todayDate = dayKey()): Promise<AppState> {
    const profileRow = await this.ensureProfile(userId);
    const avatarUrl = await this.getSignedAvatarUrl(profileRow?.avatar_path);
    const { user, booksGoalThisYear, lastActiveDate } = mapProfile(profileRow, email, avatarUrl);

    const [tasks, habitsData, waterData, fitness, expenses, books, sleep] = await Promise.all([
      tasksService.fetchAll(userId),
      habitsService.fetchAll(userId, todayDate),
      waterService.fetchToday(userId, todayDate),
      fitnessService.fetchAll(userId, todayDate),
      expensesService.fetchAll(userId, todayDate),
      booksService.fetchAll(userId, todayDate, booksGoalThisYear),
      sleepService.fetchRecent(userId),
    ]);

    return {
      lastActiveDate: todayDate || lastActiveDate,
      user,
      tasks,
      habits: habitsData.habits,
      habitHistory: habitsData.habitHistory,
      water: {
        currentMl: waterData.currentMl,
        goalMl: user.waterGoalMl,
        logs: waterData.logs,
      },
      fitness,
      expenses,
      books,
      sleep,
    };
  },
};
