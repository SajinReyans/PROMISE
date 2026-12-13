import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { actions, useUI } from '../store';
import { colors, hit, space } from '../theme';
import { T } from './ui';

export function ToastHost() {
  const { toast } = useUI();

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(actions.dismissToast, 4000);
    return () => clearTimeout(t);
  }, [toast]);

  if (!toast) return null;
  return (
    <View pointerEvents="box-none" style={styles.wrap}>
      <View accessibilityLiveRegion="polite" style={styles.toast}>
        <View style={styles.dot} />
        <T v="body" style={{ flexShrink: 1 }}>{toast.message}</T>
        {toast.undo ? (
          <Pressable accessibilityRole="button" onPress={toast.undo} style={({ pressed }) => [styles.undo, pressed && { opacity: 0.6 }]}>
            <T v="caption" color={colors.rose}>UNDO</T>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 104, alignItems: 'center', paddingHorizontal: space.lg },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.charcoal,
    borderWidth: 1,
    borderColor: colors.hairline,
    paddingLeft: space.lg,
    paddingRight: space.xs,
    minHeight: hit + 8,
    maxWidth: 520,
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.statusGreen },
  undo: { minHeight: hit, minWidth: hit, paddingHorizontal: space.md, justifyContent: 'center', borderLeftWidth: 1, borderLeftColor: colors.hairline },
});
