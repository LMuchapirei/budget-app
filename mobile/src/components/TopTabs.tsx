import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { fonts } from '../theme';
import type { ViewTab } from '../types';
import { NAV_TABS, tabFor } from './navTabs';

export function TopTabs({ view, setView }: { view: ViewTab; setView: (v: ViewTab) => void }) {
  const { colors, look } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const current = tabFor(view, look);

  return (
    <View style={styles.tabsWrapper}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingRight: 16 }}>
        <View style={styles.tabs}>
          {NAV_TABS[look].map(({ id, label, Icon }) => {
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
  );
}

const createStyles = (colors: any) =>
  StyleSheet.create({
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
