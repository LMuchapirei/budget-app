import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useBudget } from '../context/BudgetContext';
import { useTheme } from '../context/ThemeContext';
import { fonts } from '../theme';
import type { Transaction } from '../types';
import { CategoryBadge } from './CategoryBadge';

/** A scheduled payment as a line in a card, in the modern look. */
export function ScheduleRow({
  source,
  meta,
  amount,
  first,
}: {
  source: Transaction;
  meta: string;
  amount: string;
  first: boolean;
}) {
  const { colors } = useTheme();
  const { customCategories } = useBudget();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const income = source.type === 'income';
  return (
    <View style={[styles.row, !first && styles.divider]}>
      <CategoryBadge category={source.category} customCategories={customCategories} name={source.description} />
      <View style={styles.copy}>
        <Text style={styles.name} numberOfLines={1}>
          {source.description}
        </Text>
        <Text style={styles.meta} numberOfLines={2}>
          {meta}
        </Text>
      </View>
      <Text style={[styles.amount, income && { color: colors.moss }]}>
        {income ? '+' : ''}
        {amount}
      </Text>
    </View>
  );
}

const createStyles = (colors: any) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 66, paddingVertical: 10 },
    divider: { borderTopWidth: 1, borderTopColor: colors.borderSoft },
    copy: { flex: 1, minWidth: 0 },
    name: { fontFamily: fonts.bodySemibold, fontSize: 15, color: colors.ink },
    meta: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.stone500, marginTop: 1 },
    amount: { fontFamily: fonts.bodySemibold, fontSize: 15, color: colors.ink },
  });
