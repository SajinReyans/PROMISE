import { router } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AmbientField } from '../../src/components/AmbientField';
import { Button, Card, Field, T } from '../../src/components/ui';
import { useAuth } from '../../src/context/AuthContext';
import { normalizeAuthError } from '../../src/lib/errors';
import { colors, space } from '../../src/theme';

export default function ForgotPasswordScreen() {
  const insets = useSafeAreaInsets();
  const { configured, resetPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!email.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await resetPassword(email);
      setSent(true);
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
          <T v="micro" color={colors.rose}>ACCOUNT RECOVERY</T>
          <T v="h1">RESET PASSWORD</T>
        </View>

        <Card style={{ gap: space.lg }}>
          {sent ? (
            <>
              <T v="title" color={colors.aura}>RECOVERY EMAIL SENT</T>
              <T v="body">
                IF AN ACCOUNT EXISTS FOR {email.trim().toUpperCase()}, A PASSWORD RESET LINK HAS BEEN SENT.
              </T>
              <Button label="BACK TO SIGN IN" onPress={() => router.replace('/login')} />
            </>
          ) : (
            <>
              <Field
                label="EMAIL"
                value={email}
                onChangeText={(v) => { setEmail(v); setError(null); }}
                placeholder="YOU@EXAMPLE.COM"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="done"
                onSubmitEditing={() => { void submit(); }}
              />
              {error ? <T v="caption" color={colors.rose}>{error}</T> : null}
              <Button
                label={busy ? 'SENDING...' : 'SEND RECOVERY LINK'}
                onPress={() => { void submit(); }}
                disabled={busy || !configured || !email.trim()}
              />
            </>
          )}
        </Card>

        <Button label="BACK TO SIGN IN" variant="ghost" onPress={() => router.replace('/login')} />
        </View>
      </ScrollView>
    </View>
  );
}
