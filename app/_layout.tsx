import { useFonts } from 'expo-font';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MigrationSheet } from '../src/components/MigrationSheet';
import { QuickLog } from '../src/components/QuickLog';
import { ToastHost } from '../src/components/ToastHost';
import { AuthProvider, useAuth } from '../src/context/AuthContext';
import { useUI } from '../src/store';
import { colors } from '../src/theme';

function RootNavigator() {
  const [fontsLoaded] = useFonts({ BebasNeue: require('../assets/fonts/BebasNeue-Regular.ttf') });
  const auth = useAuth();
  const ui = useUI();
  const segments = useSegments();
  const router = useRouter();

  const ready = fontsLoaded && !auth.loading && ui.hydrated;

  useEffect(() => {
    if (!ready) return;
    const segs = segments as string[];
    const inAuthGroup = segs[0] === '(auth)';
    const onResetScreen = inAuthGroup && segs[1] === 'reset-password';

    if (!auth.session) {
      if (!inAuthGroup) {
        router.replace('/login');
      }
      return;
    }

    if (auth.passwordRecovery) {
      if (!onResetScreen) {
        router.replace('/reset-password');
      }
      return;
    }

    if (inAuthGroup) {
      router.replace('/');
    }
  }, [ready, auth.session, auth.passwordRecovery, segments, router]);

  // The navigator stays mounted while loading so expo-router keeps the initial URL.
  return (
    <View style={{ flex: 1, backgroundColor: colors.void }}>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.void } }} />
      {ready ? (
        <>
          {auth.session ? (
            <>
              <QuickLog />
              <MigrationSheet />
            </>
          ) : null}
          <ToastHost />
        </>
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.void, alignItems: 'center', justifyContent: 'center' }]}>
          <View style={{ width: 40, height: 40, borderWidth: 1, borderColor: colors.rose, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: colors.rose, fontSize: 18, fontWeight: '700' }}>P</Text>
          </View>
        </View>
      )}
    </View>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <RootNavigator />
    </AuthProvider>
  );
}
