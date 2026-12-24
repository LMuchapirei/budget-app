import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { useBudget } from '../context/BudgetContext';
import { useTheme } from '../context/ThemeContext';
import { fonts } from '../theme';
import { leftToSpend } from '../utils/leftToSpend';
import { formatISODate, parseISODate } from '../utils/recurring';

const dayMonth = (iso: string) =>
  parseISODate(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** The one figure Home is about. Tapping it shows how it was worked out. */
export function SpendHero({ onAddIncome }: { onAddIncome: () => void }) {
  const { colors, theme } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const {
    convertAmountToReporting,
    convertTransactionAmountToReporting,
    formatReportingMoney,
    ledgers,
    scheduledOccurrences,
    transactions,
  } = useBudget();
  const [open, setOpen] = useState(false);

  const plan = useMemo(() => {
    const savings = new Set(ledgers.filter((l) => l.accountType === 'savings').map((l) => l.id));
    return leftToSpend({
      transactions,
      occurrences: scheduledOccurrences,
      amountOf: (t) => convertTransactionAmountToReporting(t).amount,
      occurrenceAmount: (o) => convertAmountToReporting(o.amount, o.currencyCode).amount,
      isSavings: (id) => Boolean(id && savings.has(id)),
      today: formatISODate(new Date()),
    });
  }, [convertAmountToReporting, convertTransactionAmountToReporting, ledgers, scheduledOccurrences, transactions]);

  // The card is dark in light mode, and only slightly raised in dark mode.
  const text = theme === 'dark' ? colors.ink : colors.paper;
  const card = theme === 'dark' ? colors.cream : colors.ink;
  const signed = (value: number) => `${value < 0 ? '-' : ''}${formatReportingMoney(Math.abs(value))}`;
  const income = plan.received + plan.stillToCome;
  const used = income > 0 ? Math.min(1, Math.max(0, (income - plan.left) / income)) : 0;

  const lines: [string, number][] = [
    ['Received so far', plan.received],
    ['Still to come', plan.stillToCome],
    ['Spent', -plan.spent],
    ['Bills to pay', -plan.billsToPay],
    ['Moved to savings', -plan.saved],
  ];

  if (!plan.hasIncome) {
    return (
      <View style={[styles.card, { backgroundColor: card }]}>
        <Text style={[styles.label, { color: text }]}>Spent this month</Text>
        <Text style={[styles.figure, { color: text }]} numberOfLines={1} adjustsFontSizeToFit>
          {formatReportingMoney(plan.spent)}
        </Text>
        {plan.billsToPay > 0 ? (
          <Text style={[styles.note, { color: text }]}>
            {formatReportingMoney(plan.billsToPay)} of bills still to pay
          </Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={onAddIncome}
          style={({ pressed }) => [styles.cta, { borderColor: text }, pressed && { opacity: 0.7 }]}
        >
          <Text style={[styles.ctaLabel, { color: text }]}>Add income to see what’s left to spend</Text>
        </Pressable>
      </View>
    );
  }

  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityHint="Shows how this was worked out"
      onPress={() => setOpen(!open)}
      style={[styles.card, { backgroundColor: card }]}
    >
      <View style={styles.head}>
        <Text style={[styles.label, { color: text }]}>
          {plan.left < 0 ? 'Short' : 'Left to spend'} until {dayMonth(plan.until)}
        </Text>
        <Chevron size={18} color={text} />
      </View>
      <Text style={[styles.figure, { color: text }]} numberOfLines={1} adjustsFontSizeToFit>
        {formatReportingMoney(Math.abs(plan.left))}
      </Text>
      <View style={[styles.track, { backgroundColor: `${text}26` }]}>
        <View
          style={[
            styles.fill,
            { width: `${used * 100}%`, backgroundColor: plan.left < 0 ? colors.clay : colors.rust },
          ]}
        />
      </View>
      {open ? (
        <View style={styles.lines}>
          {lines
            .filter(([, value]) => Math.abs(value) >= 0.005)
            .map(([label, value]) => (
              <View key={label} style={styles.line}>
                <Text style={[styles.lineText, { color: text }]}>{label}</Text>
                <Text style={[styles.lineText, { color: text }]}>{signed(value)}</Text>
              </View>
            ))}
          <Text style={[styles.note, { color: text }]}>
            Worked out from what you have added here. It is not your bank balance.
          </Text>
        </View>
      ) : (
        <Text style={[styles.note, { color: text }]}>
          From {formatReportingMoney(income)}, after {formatReportingMoney(plan.spent)} spent
          {plan.billsToPay > 0 ? `, ${formatReportingMoney(plan.billsToPay)} of bills to pay` : ''}
          {plan.saved > 0 ? `, ${formatReportingMoney(plan.saved)} saved` : ''}
        </Text>
      )}
    </Pressable>
  );
}

const createStyles = (colors: any) =>
  StyleSheet.create({
    card: { borderRadius: 24, padding: 22, borderWidth: 1, borderColor: colors.borderSoft },
    head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    label: { fontFamily: fonts.body, fontSize: 14, opacity: 0.85 },
    figure: { fontFamily: fonts.display, fontSize: 44, lineHeight: 56, marginTop: 2 },
    track: { height: 8, borderRadius: 4, overflow: 'hidden', marginTop: 10 },
    fill: { height: 8, borderRadius: 4 },
    note: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19, opacity: 0.85, marginTop: 12 },
    lines: { marginTop: 10 },
    line: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 },
    lineText: { fontFamily: fonts.bodyMedium, fontSize: 14 },
    cta: {
      minHeight: 46,
      borderRadius: 23,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 16,
      marginTop: 16,
    },
    ctaLabel: { fontFamily: fonts.bodyMedium, fontSize: 14 },
  });
