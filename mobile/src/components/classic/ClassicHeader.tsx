import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Search } from 'lucide-react-native';
import { useTheme } from '../../context/ThemeContext';
import { fonts } from '../../theme';
import type { HeaderProps } from '../Header';
import { MonthPicker } from '../MonthPicker';
import { TopTabs } from '../TopTabs';

export function ClassicHeader({ view, setView, onOpenSearch }: HeaderProps) {
  const { colors, navStyle } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.header}>
      <View style={styles.headerTitleRow}>
        <Text style={styles.title}>
          <Text style={styles.titleEm}>Homwe</Text>
        </Text>
        {onOpenSearch ? (
          <Pressable
            onPress={onOpenSearch}
            hitSlop={10}
            style={styles.searchButton}
            accessibilityLabel="Search and quick actions"
            accessibilityRole="button"
          >
            <Search size={18} color={colors.rust} />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.rule} />

      <MonthPicker compact />
      <Text style={[styles.subtitle, navStyle === 'bottom' && { marginBottom: 0 }]}>
        For your finances — a quiet place to keep score.
      </Text>

      {navStyle === 'top' && <TopTabs view={view} setView={setView} />}
    </View>
  );
}

const createStyles = (colors: any) =>
  StyleSheet.create({
    header: { paddingTop: 16, paddingBottom: 24, gap: 8 },
    headerTitleRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
    },
    searchButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.cream,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      marginBottom: 6,
    },
    title: {
      fontFamily: fonts.displayLight,
      fontSize: 44,
      color: colors.ink,
      letterSpacing: -0.5,
    },
    titleEm: {
      fontFamily: fonts.displayItalic,
      color: colors.rust,
    },
    rule: {
      height: 1,
      backgroundColor: 'transparent',
      borderTopWidth: 1,
      borderTopColor: colors.rust,
      borderStyle: 'dashed',
      marginVertical: 8,
      opacity: 0.5,
    },
    subtitle: {
      fontFamily: fonts.displayItalic,
      fontSize: 16,
      color: colors.stone500,
      marginBottom: 20,
    },
  });
