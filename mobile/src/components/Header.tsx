import React, { useMemo } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView } from 'react-native';
import { Search } from 'lucide-react-native';
import { useTheme } from '../context/ThemeContext';
import { ViewTab } from '../types';
import { fonts } from '../theme';
import { NAV_TABS, tabFor } from './navTabs';

interface HeaderProps {
  view: ViewTab;
  setView: (v: ViewTab) => void;
  onOpenSearch?: () => void;
}

export function Header({ view, setView, onOpenSearch }: HeaderProps) {
  const { colors, navStyle } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const current = tabFor(view);

  return (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <Text accessibilityRole="header" style={styles.title}>
          {NAV_TABS.find((tab) => tab.id === current)?.label}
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

      {navStyle === 'top' && (
        <View style={styles.tabsWrapper}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingRight: 16 }}>
            <View style={styles.tabs}>
              {NAV_TABS.map(({ id, label, Icon }) => {
                const active = current === id;
                return (
                  <Pressable
                    key={id}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    onPress={() => setView(id)}
                    style={[styles.tab, active && styles.tabActive]}
                  >
                    <Icon size={14} color={active ? colors.paper : colors.inkSoft} />
                    <Text style={[styles.tabLabel, active && { color: colors.paper }]}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        </View>
      )}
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
    tabsWrapper: {
      marginHorizontal: -24,
      paddingHorizontal: 24,
    },
    tabs: {
      flexDirection: 'row',
      gap: 4,
      padding: 4,
      backgroundColor: colors.chip,
      borderRadius: 999,
      alignSelf: 'flex-start',
    },
    tab: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 10,
      minHeight: 44,
      borderRadius: 999,
    },
    tabActive: { backgroundColor: colors.ink },
    tabLabel: {
      fontFamily: fonts.bodyMedium,
      fontSize: 13,
      color: colors.inkSoft,
    },
  });
