import { AuthChangeEvent, Session, User } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { Platform } from 'react-native';
import { AppError, isSessionExpiredError, normalizeAuthError } from '../lib/errors';
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase';

export interface SignUpResult {
  session: Session | null;
  user: User | null;
  needsEmailVerification: boolean;
}

function defaultRedirectUrl(path: string): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `${window.location.origin}/${path.replace(/^\//, '')}`;
  }
  return Linking.createURL(path);
}

export const authService = {
  isConfigured(): boolean {
    return isSupabaseConfigured();
  },

  async getSession(): Promise<Session | null> {
    if (!isSupabaseConfigured()) return null;
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      if (isSessionExpiredError(error)) {
        await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
        throw normalizeAuthError(error);
      }
      throw normalizeAuthError(error);
    }
    return data.session;
  },

  async getVerifiedUser(): Promise<User | null> {
    if (!isSupabaseConfigured()) return null;
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.getUser();
    if (error) {
      if (isSessionExpiredError(error)) {
        await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
      }
      throw normalizeAuthError(error);
    }
    return data.user;
  },

  onAuthStateChange(callback: (event: AuthChangeEvent, session: Session | null) => void): () => void {
    if (!isSupabaseConfigured()) return () => {};
    const supabase = getSupabaseClient();
    const { data } = supabase.auth.onAuthStateChange(callback);
    return () => data.subscription.unsubscribe();
  },

  async signIn(email: string, password: string): Promise<Session> {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      throw new AppError('EMAIL AND PASSWORD ARE REQUIRED.', 'validation', { retryable: false });
    }
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });
    if (error) throw normalizeAuthError(error);
    if (!data.session) {
      throw new AppError('SIGN IN DID NOT RETURN A VALID SESSION.', 'auth', { retryable: false });
    }
    return data.session;
  },

  async signUp(email: string, password: string, name?: string): Promise<SignUpResult> {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      throw new AppError('EMAIL AND PASSWORD ARE REQUIRED.', 'validation', { retryable: false });
    }
    if (password.length < 6) {
      throw new AppError('PASSWORD MUST BE AT LEAST 6 CHARACTERS.', 'validation', { retryable: false });
    }
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        emailRedirectTo: defaultRedirectUrl('/login'),
        data: {
          name: name?.trim() ?? '',
        },
      },
    });
    if (error) throw normalizeAuthError(error);
    return {
      session: data.session,
      user: data.user,
      needsEmailVerification: Boolean(data.user && !data.session),
    };
  },

  async resendVerification(email: string): Promise<void> {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      throw new AppError('ENTER YOUR EMAIL ADDRESS FIRST.', 'validation', { retryable: false });
    }
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: cleanEmail,
      options: {
        emailRedirectTo: defaultRedirectUrl('/login'),
      },
    });
    if (error) throw normalizeAuthError(error);
  },

  async resetPassword(email: string): Promise<void> {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      throw new AppError('ENTER YOUR EMAIL ADDRESS.', 'validation', { retryable: false });
    }
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: defaultRedirectUrl('/reset-password'),
    });
    if (error) throw normalizeAuthError(error);
  },

  async updatePassword(newPassword: string): Promise<void> {
    if (!newPassword || newPassword.length < 6) {
      throw new AppError('PASSWORD MUST BE AT LEAST 6 CHARACTERS.', 'validation', { retryable: false });
    }
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw normalizeAuthError(error);
  },

  async signOut(): Promise<void> {
    if (!isSupabaseConfigured()) return;
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.signOut();
    if (error && !isSessionExpiredError(error)) {
      throw normalizeAuthError(error);
    }
  },
};
