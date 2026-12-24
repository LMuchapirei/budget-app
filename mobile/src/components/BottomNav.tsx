import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { fonts } from '../theme';
import type { ViewTab } from '../types';
import { NAV_TABS } from './navTabs';

interface BottomNavProps {
  view: ViewTab;
  setView: (v: ViewTab) => void;
}

export function BottomNav({ view, setView }: BottomNavProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View
      accessibilityRole="tablist"
      style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}
    >
      {NAV_TABS.map(({ id, label, Icon }) => {
        const active = view === id;
        return (
          <Pressable
            key={id}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: active }}
            onPress={() => setView(id)}
            style={({ pressed }) => [styles.item, pressed && { opacity: 0.7 }]}
          >
            <View style={[styles.iconWrap, active && styles.iconWrapActive]}>
              <Icon size={20} color={active ? colors.rust : colors.stone500} />
            </View>
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.15}
              style={[styles.label, active && styles.labelActive]}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const createStyles = (colors: any) =>
  StyleSheet.create({
    bar: {
      flexDirection: 'row',
      paddingTop: 8,
      paddingHorizontal: 4,
      backgroundColor: colors.cream,
      borderTopWidth: 1,
      borderTopColor: colors.borderSoft,
    },
    item: { flex: 1, minHeight: 48, alignItems: 'center', gap: 3 },
    iconWrap: {
      paddingHorizontal: 16,
      paddingVertical: 4,
      borderRadius: 999,
    },
    iconWrapActive: { backgroundColor: colors.chip },
    label: {
      fontFamily: fonts.bodyMedium,
      fontSize: 11,
      color: colors.stone500,
    },
    labelActive: { color: colors.ink },
  });
