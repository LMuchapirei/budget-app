import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Plus } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { fonts } from '../theme';
import type { ViewTab } from '../types';
import { NAV_TABS, tabFor, type NavTab } from './navTabs';

interface BottomNavProps {
  view: ViewTab;
  setView: (v: ViewTab) => void;
  onAdd: () => void;
}

export function BottomNav({ view, setView, onAdd }: BottomNavProps) {
  const { colors, look } = useTheme();
  const tabs = NAV_TABS[look];
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const renderTab = ({ id, label, Icon }: NavTab) => {
    const active = tabFor(view, look) === id;
    return (
      <Pressable
        key={id}
        accessibilityRole="tab"
        accessibilityLabel={label}
        accessibilityState={{ selected: active }}
        onPress={() => setView(id)}
        style={({ pressed }) => [styles.item, pressed && { opacity: 0.7 }]}
      >
        <View
          // Without a background, phones merge this view into its parent and can lose its corners.
          collapsable={false}
          style={[styles.iconWrap, active && styles.iconWrapActive]}
        >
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
  };

  return (
    <View
      accessibilityRole="tablist"
      style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}
    >
      {(look === 'modern' ? tabs.slice(0, 2) : tabs).map(renderTab)}
      {look === 'modern' ? (
      <View style={styles.item}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add money spent or received"
          onPress={onAdd}
          style={({ pressed }) => [styles.add, pressed && { opacity: 0.85 }]}
        >
          <Plus size={26} color={colors.paper} strokeWidth={2} />
        </Pressable>
      </View>
      ) : null}
      {look === 'modern' ? tabs.slice(2).map(renderTab) : null}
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
    add: {
      width: 58,
      height: 48,
      borderRadius: 17,
      backgroundColor: colors.rust,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconWrap: {
      paddingHorizontal: 16,
      paddingVertical: 4,
      borderRadius: 14,
      overflow: 'hidden',
      backgroundColor: 'transparent',
    },
    iconWrapActive: { backgroundColor: colors.chip },
    label: {
      fontFamily: fonts.bodyMedium,
      fontSize: 12,
      color: colors.stone500,
    },
    labelActive: { color: colors.ink },
  });
