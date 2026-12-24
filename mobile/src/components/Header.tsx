import React, { useMemo } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Search } from 'lucide-react-native';
import { useTheme } from '../context/ThemeContext';
import { ViewTab } from '../types';
import { fonts } from '../theme';
import { ClassicHeader } from './classic/ClassicHeader';
import { NAV_TABS, tabFor } from './navTabs';
import { TopTabs } from './TopTabs';

export interface HeaderProps {
  view: ViewTab;
  setView: (v: ViewTab) => void;
  onOpenSearch?: () => void;
}

export function Header(props: HeaderProps) {
  const { look } = useTheme();
  return look === 'classic' ? <ClassicHeader {...props} /> : <ModernHeader {...props} />;
}

function ModernHeader({ view, setView, onOpenSearch }: HeaderProps) {
  const { colors, look, navStyle } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const current = tabFor(view, look);

  return (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <Text accessibilityRole="header" style={styles.title}>
          {NAV_TABS[look].find((tab) => tab.id === current)?.label}
        </Text>
        {onOpenSearch ? (
          <Pressable
            onPress={onOpenSearch}
            style={styles.searchButton}
            accessibilityLabel="Search and quick actions"
            accessibilityRole="button"
          >
            <Search size={20} color={colors.rust} />
          </Pressable>
        ) : null}
      </View>

      {navStyle === 'top' && <TopTabs view={view} setView={setView} />}
    </View>
  );
}

const createStyles = (colors: any) =>
  StyleSheet.create({
    header: { paddingTop: 16, paddingBottom: 18, gap: 16 },
    titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    title: { fontFamily: fonts.display, fontSize: 34, color: colors.ink },
    searchButton: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.cream,
      borderWidth: 1,
      borderColor: colors.borderSoft,
    },
  });
