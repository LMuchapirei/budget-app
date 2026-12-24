import React, { useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { fonts } from '../theme';

const VISIBLE_MS = 7000;

interface ToastProps {
  /** A new one restarts the timer. */
  id: string;
  title: string;
  meta: string;
  /** Distance from the bottom, to clear the add button. */
  bottom: number;
  actions: { label: string; onPress: () => void }[];
  onDone: () => void;
}

/** Says what just happened, and is the way back from a wrong tap. */
export function Toast({ id, title, meta, bottom, actions, onDone }: ToastProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  useEffect(() => {
    const timer = setTimeout(onDone, VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [id]);

  return (
    <View style={[styles.toast, { bottom }]} accessibilityLiveRegion="polite">
      <View style={styles.copy}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {meta}
        </Text>
      </View>
      {actions.map(({ label, onPress }) => (
        <Pressable key={label} accessibilityRole="button" onPress={onPress} hitSlop={6} style={styles.action}>
          <Text style={styles.actionLabel}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const createStyles = (colors: any) =>
  StyleSheet.create({
    toast: {
      position: 'absolute',
      left: 16,
      right: 16,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingLeft: 18,
      paddingRight: 8,
      paddingVertical: 8,
      borderRadius: 18,
      backgroundColor: colors.ink,
    },
    copy: { flex: 1, minWidth: 0 },
    title: { fontFamily: fonts.bodySemibold, fontSize: 14, color: colors.paper },
    meta: { fontFamily: fonts.body, fontSize: 12, color: colors.paper, opacity: 0.75, marginTop: 1 },
    action: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 },
    actionLabel: { fontFamily: fonts.bodySemibold, fontSize: 14, color: colors.paper, textDecorationLine: 'underline' },
  });
