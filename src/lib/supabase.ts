import { createClient, SupabaseClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { AppState, Platform } from 'react-native';
import { Database } from '../types/database';
import { AppError } from './errors';

const CHUNK_SIZE = 1800; // Stays safely below Android SecureStore's 2048-byte value limit
const chunkCountKey = (key: string) => `${key}.__chunks`;
const chunkPartKey = (key: string, index: number) => `${key}.__chunk_${index}`;

const memoryStorage = new Map<string, string>();

const webStorage = {
  getItem(key: string): string | null {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(key);
    }
    return memoryStorage.get(key) ?? null;
  },
  setItem(key: string, value: string): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
      return;
    }
    memoryStorage.set(key, value);
  },
  removeItem(key: string): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(key);
      return;
    }
    memoryStorage.delete(key);
  },
};

/**
 * Chunked SecureStore adapter for Supabase Auth session persistence on iOS & Android.
 * Never persists auth tokens or credentials in AsyncStorage.
 */
export const supabaseSessionStorage = {
  async getItem(key: string): Promise<string | null> {
    if (Platform.OS === 'web') {
      return webStorage.getItem(key);
    }
    try {
      const countRaw = await SecureStore.getItemAsync(chunkCountKey(key));
      if (countRaw !== null) {
        const count = Number.parseInt(countRaw, 10);
        if (!Number.isFinite(count) || count <= 0) return null;
        const parts: string[] = [];
        for (let i = 0; i < count; i += 1) {
          const part = await SecureStore.getItemAsync(chunkPartKey(key, i));
          if (part === null) return null;
          parts.push(part);
        }
        return parts.join('');
      }
      return await SecureStore.getItemAsync(key);
    } catch {
      return null;
    }
  },

  async setItem(key: string, value: string): Promise<void> {
    if (Platform.OS === 'web') {
      webStorage.setItem(key, value);
      return;
    }
    await this.removeItem(key);
    if (value.length <= CHUNK_SIZE) {
      await SecureStore.setItemAsync(key, value);
      return;
    }
    const chunks: string[] = [];
    for (let offset = 0; offset < value.length; offset += CHUNK_SIZE) {
      chunks.push(value.slice(offset, offset + CHUNK_SIZE));
    }
    await Promise.all(chunks.map((chunk, i) => SecureStore.setItemAsync(chunkPartKey(key, i), chunk)));
    await SecureStore.setItemAsync(chunkCountKey(key), String(chunks.length));
  },

  async removeItem(key: string): Promise<void> {
    if (Platform.OS === 'web') {
      webStorage.removeItem(key);
      return;
    }
    try {
      const countRaw = await SecureStore.getItemAsync(chunkCountKey(key));
      if (countRaw !== null) {
        const count = Number.parseInt(countRaw, 10);
        if (Number.isFinite(count) && count > 0) {
          await Promise.all(
            Array.from({ length: count }, (_, i) => SecureStore.deleteItemAsync(chunkPartKey(key, i)).catch(() => {})),
          );
        }
        await SecureStore.deleteItemAsync(chunkCountKey(key)).catch(() => {});
      }
      await SecureStore.deleteItemAsync(key).catch(() => {});
    } catch {
      // ignore cleanup failures
    }
  },
};

export function getSupabaseConfig(): { url: string; publishableKey: string } {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? '';
  const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ?? '';
  return { url, publishableKey };
}

export function isSupabaseConfigured(): boolean {
  const { url, publishableKey } = getSupabaseConfig();
  return Boolean(url && publishableKey && !url.includes('your-project-ref'));
}

let client: SupabaseClient<Database> | null = null;
let appStateWired = false;

export function getSupabaseClient(): SupabaseClient<Database> {
  if (client) return client;
  const { url, publishableKey } = getSupabaseConfig();
  if (!url || !publishableKey) {
    throw new AppError(
      'SUPABASE NOT CONFIGURED. SET EXPO_PUBLIC_SUPABASE_URL AND EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY.',
      'config',
      { retryable: false },
    );
  }
  client = createClient<Database>(url, publishableKey, {
    auth: {
      storage: supabaseSessionStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: Platform.OS === 'web',
    },
  });

  if (!appStateWired && Platform.OS !== 'web') {
    appStateWired = true;
    AppState.addEventListener('change', (state) => {
      if (!client) return;
      if (state === 'active') {
        void client.auth.startAutoRefresh();
      } else {
        void client.auth.stopAutoRefresh();
      }
    });
  }

  return client;
}
