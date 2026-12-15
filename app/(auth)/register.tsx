import { router } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AmbientField } from '../../src/components/AmbientField';
import { Button, Card, Field, T } from '../../src/components/ui';
import { useAuth } from '../../src/context/AuthContext';
import { normalizeAuthError } from '../../src/lib/errors';
import { colors, space } from '../../src/theme';

export default function RegisterScreen() {
  const insets = useSafeAreaInsets();
  const { configured, signUp, resendVerification } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingVerify, setPendingVerify] = useState(false);
  const [resent, setResent] = useState(false);

  const submit = async () => {
    if (!email.trim() || !password) return;
    if (password.length < 6) {
      setError('PASSWORD MUST BE AT LEAST 6 CHARACTERS.');
      return;
    }
    if (password !== confirm) {
      setError('PASSWORDS DO NOT MATCH.');
      return;
    }

    setBusy(true);
    setError(null);
    setResent(false);
    try {
      const res = await signUp(email, password, name);
      if (res.needsEmailVerification) {
        setPendingVerify(true);
      }
    } catch (err) {
      setError(normalizeAuthError(err).message);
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
          <T v="micro" color={colors.rose}>NEW ACCOUNT</T>
          <T v="h1">REGISTER</T>
          <T v="caption" color={colors.muted}>CREATE YOUR PERSONAL PROMISE ACCOUNT</T>
        </View>

        {pendingVerify ? (
          <Card style={{ gap: space.lg }}>
            <T v="title" color={colors.aura}>VERIFY YOUR EMAIL</T>
            <T v="body">
              WE SENT A VERIFICATION LINK TO {email.trim().toUpperCase()}. CONFIRM YOUR EMAIL, THEN SIGN IN.
            </T>
            {error ? <T v="caption" color={colors.rose}>{error}</T> : null}
            {resent ? <T v="caption" color={colors.aura}>VERIFICATION EMAIL RESENT.</T> : null}
            <View style={{ gap: space.sm }}>
              <Button label="BACK TO SIGN IN" onPress={() => router.replace('/login')} />
              <Button label="RESEND EMAIL" variant="secondary" onPress={() => { void handleResend(); }} disabled={busy} />
            </View>
          </Card>
        ) : (
          <Card style={{ gap: space.lg }}>
            <Field label="NAME (OPTIONAL)" value={name} onChangeText={setName} placeholder="YOUR NAME" autoCapitalize="words" />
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
              placeholder="AT LEAST 6 CHARACTERS"
              secureTextEntry
              autoCapitalize="none"
            />
            <Field
              label="CONFIRM PASSWORD"
              value={confirm}
              onChangeText={(v) => { setConfirm(v); setError(null); }}
              placeholder="REPEAT PASSWORD"
              secureTextEntry
              autoCapitalize="none"
              returnKeyType="done"
              onSubmitEditing={() => { void submit(); }}
            />
            {error ? <T v="caption" color={colors.rose}>{error}</T> : null}
            <Button
              label={busy ? 'CREATING...' : 'CREATE ACCOUNT'}
              onPress={() => { void submit(); }}
              disabled={busy || !configured || !email.trim() || !password || !confirm}
            />
          </Card>
        )}

        <Button label="ALREADY HAVE AN ACCOUNT? SIGN IN" variant="ghost" onPress={() => router.replace('/login')} />
        </View>
      </ScrollView>
    </View>
  );
}
