import { Session, User } from '@supabase/supabase-js';
import React, { createContext, useContext, useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { isSessionExpiredError, normalizeAuthError } from '../lib/errors';
import { authService, SignUpResult } from '../services/auth.service';
import { actions, clearSessionState, hydrate, hydrateForUser, useUI } from '../store';

interface AuthContextValue {
  configured: boolean;
  loading: boolean;
  session: Session | null;
  user: User | null;
  passwordRecovery: boolean;
  authNotice: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, name?: string) => Promise<SignUpResult>;
  resendVerification: (email: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  signOut: () => Promise<void>;
  clearAuthNotice: () => void;
  clearPasswordRecovery: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const ui = useUI();
  const configured = authService.isConfigured();
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [passwordRecovery, setPasswordRecovery] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    async function bootstrap() {
      try {
        const existing = await authService.getSession();
        if (!mounted) return;
        if (existing?.user) {
          setSession(existing);
          await hydrateForUser(existing.user.id, existing.user.email ?? '');
        } else {
          setSession(null);
          await hydrate();
        }
      } catch (err) {
        if (!mounted) return;
        const appErr = normalizeAuthError(err);
        if (isSessionExpiredError(err)) {
          setAuthNotice('SESSION EXPIRED. PLEASE SIGN IN AGAIN.');
        } else {
          setAuthNotice(appErr.message);
        }
        setSession(null);
        clearSessionState();
        await hydrate();
      } finally {
        if (mounted) setLoading(false);
      }
    }

    void bootstrap();

    const unsub = authService.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;

      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecovery(true);
        setSession(nextSession);
        return;
      }

      if (event === 'SIGNED_OUT') {
        setSession(null);
        setPasswordRecovery(false);
        clearSessionState();
        return;
      }

      if (nextSession?.user) {
        setSession(nextSession);
        setAuthNotice(null);
        void hydrateForUser(nextSession.user.id, nextSession.user.email ?? '').catch((err) => {
          if (isSessionExpiredError(err) && mounted) {
            setAuthNotice('SESSION EXPIRED. PLEASE SIGN IN AGAIN.');
            void authService.signOut().catch(() => {});
          }
        });
      }
    });

    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  // Foreground rollover + connectivity sync retry
  useEffect(() => {
    const appSub = AppState.addEventListener('change', (st) => {
      if (st === 'active') {
        actions.rollover();
      }
    });

    const onWebOnline = () => {
      if (session?.user) {
        void actions.syncNow();
      }
    };
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.addEventListener('online', onWebOnline);
    }

    return () => {
      appSub.remove();
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.removeEventListener('online', onWebOnline);
      }
    };
  }, [session]);

  // Periodic retry while offline/pending queue items remain
  useEffect(() => {
    if (!session?.user || ui.sync.pendingCount === 0) return;
    const timer = setInterval(() => {
      void actions.syncNow();
    }, 30_000);
    return () => clearInterval(timer);
  }, [session, ui.sync.pendingCount]);

  const value: AuthContextValue = {
    configured,
    loading,
    session,
    user: session?.user ?? null,
    passwordRecovery,
    authNotice,
    async signIn(email, password) {
      setAuthNotice(null);
      const next = await authService.signIn(email, password);
      setSession(next);
      await hydrateForUser(next.user.id, next.user.email ?? email);
    },
    async signUp(email, password, name) {
      setAuthNotice(null);
      const res = await authService.signUp(email, password, name);
      if (res.session) {
        setSession(res.session);
        await hydrateForUser(res.session.user.id, res.session.user.email ?? email);
      }
      return res;
    },
    async resendVerification(email) {
      await authService.resendVerification(email);
    },
    async resetPassword(email) {
      await authService.resetPassword(email);
    },
    async updatePassword(newPassword) {
      await authService.updatePassword(newPassword);
      setPasswordRecovery(false);
    },
    async signOut() {
      await authService.signOut();
      setSession(null);
      setPasswordRecovery(false);
      clearSessionState();
    },
    clearAuthNotice: () => setAuthNotice(null),
    clearPasswordRecovery: () => setPasswordRecovery(false),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
