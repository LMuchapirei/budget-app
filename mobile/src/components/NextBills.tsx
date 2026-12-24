import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useBudget } from '../context/BudgetContext';
import { useTheme } from '../context/ThemeContext';
import { fonts } from '../theme';
import { dueLabel, isOpen } from '../utils/leftToSpend';
import { parseISODate } from '../utils/recurring';
import { CategoryBadge } from './CategoryBadge';
import { Section } from './ui/Layout';

/** The bills to pay soonest. Paying, skipping and postponing happen in Bills. */
export function NextBills({ onOpenBills }: { onOpenBills: () => void }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { activeLedger, customCategories, formatMoneyForLedger, scheduledOccurrences } = useBudget();

  const bills = scheduledOccurrences
    .filter((o) => o.type === 'expense' && isOpen(o) && (!activeLedger || o.source.ledgerId === activeLedger.id))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 3);
  if (bills.length === 0) return null;

  return (
    <Section title="Next bills" action={{ label: 'See all', onPress: onOpenBills }}>
      <View style={styles.card}>
        {bills.map((bill, index) => {
          const late = bill.daysUntilDue < 0;
          return (
            <Pressable
              key={bill.id}
              accessibilityRole="button"
              accessibilityLabel={`${bill.source.description}, ${formatMoneyForLedger(bill.amount, bill.source.ledgerId)}, ${dueLabel(bill.daysUntilDue)}. Open Bills`}
              onPress={onOpenBills}
              style={({ pressed }) => [styles.row, index > 0 && styles.divider, pressed && { opacity: 0.7 }]}
            >
              <CategoryBadge
                category={bill.source.category}
                customCategories={customCategories}
                name={bill.source.description}
              />
              <View style={styles.copy}>
                <Text style={styles.name} numberOfLines={1}>
                  {bill.source.description}
                </Text>
                <Text style={styles.meta}>
                  {late ? 'Was due ' : ''}
                  {parseISODate(bill.dueDate).toLocaleDateString('en-GB', {
                    weekday: late ? undefined : 'short',
                    day: 'numeric',
                    month: 'short',
                  })}
                </Text>
              </View>
              <View style={styles.side}>
                <Text style={styles.amount}>{formatMoneyForLedger(bill.amount, bill.source.ledgerId)}</Text>
                <View style={[styles.pill, late && { backgroundColor: `${colors.clay}22` }]}>
                  <Text style={[styles.pillLabel, late && { color: colors.clay }]}>{dueLabel(bill.daysUntilDue)}</Text>
                </View>
              </View>
            </Pressable>
          );
        })}
      </View>
    </Section>
  );
}

const createStyles = (colors: any) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.cream,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      paddingHorizontal: 14,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68, paddingVertical: 10 },
    divider: { borderTopWidth: 1, borderTopColor: colors.borderSoft },
    copy: { flex: 1, minWidth: 0 },
    name: { fontFamily: fonts.bodySemibold, fontSize: 15, color: colors.ink },
    meta: { fontFamily: fonts.body, fontSize: 13, color: colors.stone500, marginTop: 2 },
    side: { alignItems: 'flex-end', gap: 4 },
    amount: { fontFamily: fonts.bodySemibold, fontSize: 15, color: colors.ink },
    pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 9, backgroundColor: colors.chip },
    pillLabel: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.inkSoft },
  });
