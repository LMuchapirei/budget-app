import React, { useMemo } from 'react';
import { Pressable, View, Text, StyleSheet } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { fonts } from '../../theme';

export function Section({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: { label: string; onPress: () => void };
  children: React.ReactNode;
}) {
  const { colors, look } = useTheme();
  const classic = look === 'classic';
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View>
      <View style={[styles.sectionHead, classic && styles.classicHead]}>
        <Text style={[styles.sectionTitle, classic && styles.classicTitle]}>
          {title}
        </Text>
        {subtitle ? <Text style={[styles.sectionSubtitle, classic && styles.classicSubtitle]}>{subtitle}</Text> : null}
        {action ? (
          <Pressable accessibilityRole="button" onPress={action.onPress} style={styles.sectionAction}>
            <Text style={styles.sectionActionLabel}>{action.label}</Text>
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

export function Empty({ msg }: { msg: string }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.empty}>
      <Text style={styles.emptyText}>{msg}</Text>
    </View>
  );
}

export function Legend({ color, label, hollow }: { color: string; label: string; hollow?: boolean }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.legendItem}>
      <View style={[
          styles.legendDot,
          hollow ? { borderWidth: 1.5, borderColor: color } : { backgroundColor: color },
        ]} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

const createStyles = (colors: any) =>
  StyleSheet.create({
    sectionHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      minHeight: 44,
      marginBottom: 6,
    },
    sectionTitle: {
      flexShrink: 1,
      fontFamily: fonts.bodySemibold,
      fontSize: 16,
      color: colors.ink,
    },
    sectionOrnament: {
      color: colors.rust,
      opacity: 0.4,
    },
    sectionSubtitle: {
      fontFamily: fonts.bodyMedium,
      fontSize: 13,
      color: colors.stone500,
    },
    classicHead: { alignItems: 'flex-end', minHeight: 0, marginBottom: 14 },
    classicTitle: { fontFamily: fonts.displayLight, fontSize: 24 },
    classicSubtitle: { fontSize: 10, letterSpacing: 1.6, textTransform: 'uppercase' },
    sectionAction: { minHeight: 44, justifyContent: 'center', paddingLeft: 16 },
    sectionActionLabel: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.rust },
    empty: {
      paddingVertical: 48,
      alignItems: 'center',
      backgroundColor: colors.chip,
      borderRadius: 18,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: colors.borderSoft,
      marginTop: 8,
    },
    emptyText: {
      fontFamily: fonts.displayItalic,
      color: colors.stone500,
      fontSize: 14,
    },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    legendDot: { width: 8, height: 8, borderRadius: 4 },
    legendText: {
      fontFamily: fonts.body,
      fontSize: 12,
      color: colors.stone500,
    },
  });
