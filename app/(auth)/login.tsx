import { router } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AmbientField } from '../../src/components/AmbientField';
import { Button, Card, Field, T } from '../../src/components/ui';
import { useAuth } from '../../src/context/AuthContext';
import { normalizeAuthError } from '../../src/lib/errors';
import { colors, space } from '../../src/theme';

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const { configured, signIn, resendVerification, authNotice, clearAuthNotice } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsVerify, setNeedsVerify] = useState(false);
  const [resent, setResent] = useState(false);

  const submit = async () => {
    if (!email.trim() || !password) return;
    setBusy(true);
    setError(null);
    setNeedsVerify(false);
    setResent(false);
    clearAuthNotice();
    try {
      await signIn(email, password);
    } catch (err) {
      const appErr = normalizeAuthError(err);
      setError(appErr.message);
      if (appErr.code === 'email_not_confirmed' || appErr.message.includes('NOT VERIFIED')) {
        setNeedsVerify(true);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    setBusy(true);
    setError(null);
    try {
      await resendVerification(email);
      setResent(true);
    } catch (err) {
      setError(normalizeAuthError(err).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.void }}>
      <AmbientField />
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'center',
          paddingTop: insets.top + space.xxxl,
          paddingBottom: insets.bottom + space.xxxl,
          paddingHorizontal: space.lg,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ width: '100%', maxWidth: 420, alignSelf: 'center', gap: space.xxl }}>
        <View style={{ gap: space.xs }}>
          <T v="micro" color={colors.rose}>QUIET PERSONAL OPERATING SYSTEM</T>
          <T v="hero">PROMISE</T>
          <T v="caption" color={colors.muted}>SIGN IN TO SYNC YOUR PROMISES ACROSS DEVICES</T>
        </View>

        {!configured ? (
          <Card style={{ gap: space.sm, borderColor: colors.statusAmber }}>
            <T v="micro" color={colors.statusAmber}>CONFIGURATION REQUIRED</T>
            <T v="body">
              SET EXPO_PUBLIC_SUPABASE_URL AND EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY IN YOUR .ENV FILE TO ENABLE CLOUD AUTH AND SYNC.
            </T>
          </Card>
        ) : null}

        {authNotice ? (
          <Card style={{ gap: space.xs, borderColor: colors.rose }}>
            <T v="caption" color={colors.rose}>{authNotice}</T>
          </Card>
        ) : null}

        <Card style={{ gap: space.lg }}>
          <Field
            label="EMAIL"
            value={email}
            onChangeText={(v) => { setEmail(v); setError(null); }}
            placeholder="YOU@EXAMPLE.COM"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Field
            label="PASSWORD"
            value={password}
            onChangeText={(v) => { setPassword(v); setError(null); }}
            placeholder="••••••••"
            secureTextEntry
            autoCapitalize="none"
            returnKeyType="done"
            onSubmitEditing={() => { void submit(); }}
          />

          {error ? <T v="caption" color={colors.rose}>{error}</T> : null}
          {resent ? <T v="caption" color={colors.aura}>VERIFICATION EMAIL SENT. CHECK YOUR INBOX.</T> : null}

          <View style={{ gap: space.sm }}>
            <Button
              label={busy ? 'SIGNING IN...' : 'SIGN IN'}
              onPress={() => { void submit(); }}
              disabled={busy || !configured || !email.trim() || !password}
            />
            {needsVerify ? (
              <Button
                label="RESEND VERIFICATION EMAIL"
                variant="secondary"
                onPress={() => { void handleResend(); }}
                disabled={busy || !email.trim()}
              />
            ) : null}
          </View>
        </Card>

        <View style={{ gap: space.sm }}>
          <Button label="CREATE ACCOUNT" variant="secondary" onPress={() => router.push('/register')} />
          <Button label="FORGOT PASSWORD" variant="ghost" onPress={() => router.push('/forgot-password')} />
        </View>
        </View>
      </ScrollView>
    </View>
  );
}
