import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { fonts } from '../theme';
import type { ViewTab } from '../types';

const HALVES: { id: ViewTab; label: string }[] = [
  { id: 'reports', label: 'So far' },
  { id: 'projections', label: 'Looking ahead' },
];

export function ReportsSwitch({ view, setView }: { view: ViewTab; setView: (v: ViewTab) => void }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={styles.row}>
      {HALVES.map(({ id, label }) => (
        <Pressable
          key={id}
          accessibilityRole="button"
          accessibilityState={{ selected: view === id }}
          onPress={() => setView(id)}
          style={[styles.half, view === id && { backgroundColor: colors.ink }]}
        >
          <Text style={[styles.label, view === id && { color: colors.paper }]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const createStyles = (colors: any) =>
  StyleSheet.create({
    row: { flexDirection: 'row', padding: 4, borderRadius: 999, backgroundColor: colors.chip, marginBottom: 18 },
    half: { flex: 1, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
    label: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.inkSoft },
  });
