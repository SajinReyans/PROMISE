import { router } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AmbientField } from '../../src/components/AmbientField';
import { Button, Card, Field, T } from '../../src/components/ui';
import { useAuth } from '../../src/context/AuthContext';
import { normalizeAuthError } from '../../src/lib/errors';
import { colors, space } from '../../src/theme';

export default function ResetPasswordScreen() {
  const insets = useSafeAreaInsets();
  const { updatePassword } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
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
    try {
      await updatePassword(password);
      router.replace('/');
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
          <T v="h1">SET NEW PASSWORD</T>
        </View>

        <Card style={{ gap: space.lg }}>
          <Field
            label="NEW PASSWORD"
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
          <Button label={busy ? 'SAVING...' : 'UPDATE PASSWORD'} onPress={() => { void submit(); }} disabled={busy || !password || !confirm} />
        </Card>
        </View>
      </ScrollView>
    </View>
  );
}
