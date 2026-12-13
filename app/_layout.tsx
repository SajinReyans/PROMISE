import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { QuickLog } from '../src/components/QuickLog';
import { ToastHost } from '../src/components/ToastHost';
import { actions, hydrate, useUI } from '../src/store';
import { colors } from '../src/theme';

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ BebasNeue: require('../assets/fonts/BebasNeue-Regular.ttf') });
  const ui = useUI();

  useEffect(() => {
    hydrate();
    // A new day while the app sat in the background resets the daily counters.
    const sub = AppState.addEventListener('change', (st) => st === 'active' && actions.rollover());
    return () => sub.remove();
  }, []);

  const ready = fontsLoaded && ui.hydrated;

  // The navigator stays mounted while loading so expo-router keeps the initial URL.
  return (
    <View style={{ flex: 1, backgroundColor: colors.void }}>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.void } }} />
      {ready ? (
        <>
          <QuickLog />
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
