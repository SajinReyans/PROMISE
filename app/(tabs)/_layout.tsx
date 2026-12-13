import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { ComponentProps } from 'react';
import { ColorValue, StyleSheet, View } from 'react-native';
import { T } from '../../src/components/ui';
import { useStore } from '../../src/store';
import { colors, fonts } from '../../src/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

function label(text: string) {
  return ({ focused }: { focused: boolean }) => (
    <View style={{ alignItems: 'center' }}>
      <T v="micro" color={focused ? colors.rose : colors.muted}>{text}</T>
      <View style={{ height: 2, width: 16, marginTop: 3, backgroundColor: focused ? colors.rose : 'transparent' }} />
    </View>
  );
}

function icon(name: IconName) {
  return ({ color }: { color: ColorValue }) => <Ionicons name={name} size={22} color={color as string} />;
}

function Monogram({ focused }: { focused: boolean }) {
  const name = useStore().user.name;
  return (
    <View style={[styles.mono, focused && { borderColor: colors.rose }]}>
      {name.trim() ? <T v="caption" color={colors.rose}>{name.trim().charAt(0).toUpperCase()}</T> : <Ionicons name="person-outline" size={14} color={colors.rose} />}
    </View>
  );
}

// Bottom bar holds the reference's five items; the life modules are stack routes in app/.
export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.rose,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: 'rgba(9, 9, 13, 0.97)', borderTopColor: colors.hairline, borderTopWidth: StyleSheet.hairlineWidth },
        tabBarLabelStyle: { fontFamily: fonts.display },
        sceneStyle: { backgroundColor: colors.void },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'HOME', tabBarLabel: label('HOME'), tabBarIcon: icon('grid-outline') }} />
      <Tabs.Screen name="tasks" options={{ title: 'TASKS', tabBarLabel: label('TASKS'), tabBarIcon: icon('checkmark-circle-outline') }} />
      <Tabs.Screen name="habits" options={{ title: 'HABITS', tabBarLabel: label('HABITS'), tabBarIcon: icon('flame-outline') }} />
      <Tabs.Screen name="insights" options={{ title: 'INSIGHTS', tabBarLabel: label('INSIGHTS'), tabBarIcon: icon('bar-chart-outline') }} />
      <Tabs.Screen name="profile" options={{ title: 'PROFILE', tabBarLabel: label('PROFILE'), tabBarIcon: ({ focused }) => <Monogram focused={focused} /> }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  mono: { width: 22, height: 22, borderWidth: 1, borderColor: 'rgba(232, 62, 133, 0.6)', backgroundColor: colors.plum, alignItems: 'center', justifyContent: 'center' },
});
