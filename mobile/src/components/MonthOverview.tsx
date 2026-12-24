import React, { useMemo } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SpendingPaceCard } from '../charts/SpendingPaceCard';
import { ALL_LEDGER_ID, useBudget } from '../context/BudgetContext';
import { useTheme } from '../context/ThemeContext';
import { fonts } from '../theme';
import { comparisonRange } from '../utils/chartData';
import { formatCompactCurrencyAmount } from '../utils/currency';
import { parseISODate } from '../utils/recurring';
import { Empty, Section } from './ui/Layout';
import { MonthlySummary } from './ui/MonthlySummary';
import { useAccountTotals } from './useAccountTotals';

const shortDate = (iso: string) =>
  parseISODate(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/** The chosen period in numbers, against the one before, and how fast money went. */
export function MonthOverview({ showAllTime }: { showAllTime?: boolean }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const {
    activeLedgerId,
    convertTransactionAmountToReporting,
    dateFilter,
    formatActiveMoney,
    getTransactionAmountForActiveView,
    scopedTransactions,
    stats,
  } = useBudget();
  const { width } = useWindowDimensions();
  const allTime = useAccountTotals();
  const hasEntries = scopedTransactions.some(
    (t) => t.date >= dateFilter.startDate && t.date <= dateFilter.endDate,
  );

  // The fair period to compare with, used by the summary card.
  const previousRange = useMemo(() => comparisonRange(dateFilter), [dateFilter]);
  const prevStats = useMemo(() => {
    let income = 0;
    let expenses = 0;
    scopedTransactions.forEach((t) => {
      if (t.transferPairId) return;
      if (t.date < previousRange.startDate || t.date > previousRange.endDate) return;
      const amount =
        activeLedgerId === ALL_LEDGER_ID
          ? convertTransactionAmountToReporting(t).amount
          : Number(t.amount);
      if (t.type === 'income') income += amount;
      else expenses += amount;
    });
    return { income, expenses, balance: income - expenses };
  }, [
    activeLedgerId,
    convertTransactionAmountToReporting,
    previousRange,
    scopedTransactions,
  ]);

  const summaryDeltas = useMemo(() => {
    const pct = (current: number, prev: number) => {
      if (!Number.isFinite(prev) || prev === 0) {
        return current === 0 ? 0 : null;
      }
      return ((current - prev) / Math.abs(prev)) * 100;
    };
    const savings = (income: number, expenses: number) =>
      income > 0 ? ((income - expenses) / income) * 100 : null;
    return {
      income: pct(stats.income, prevStats.income),
      expenses: pct(stats.expenses, prevStats.expenses),
      savings: savings(stats.income, stats.expenses),
      prevSavings: savings(prevStats.income, prevStats.expenses),
    };
  }, [prevStats, stats]);

  const summaryEyebrow = useMemo(() => {
    const start = parseISODate(dateFilter.startDate);
    const end = parseISODate(dateFilter.endDate);
    const sameMonth =
      start.getFullYear() === end.getFullYear() && start.getMonth() === end.getMonth();
    const startOfMonth =
      start.getDate() === 1 &&
      end.getDate() === new Date(end.getFullYear(), end.getMonth() + 1, 0).getDate();
    if (sameMonth && startOfMonth) {
      return start.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }).toUpperCase();
    }
    return 'SELECTED PERIOD';
  }, [dateFilter]);

  const previousLabel = `${shortDate(previousRange.startDate)} – ${shortDate(previousRange.endDate)}`;
  const formatTick = (n: number) => formatCompactCurrencyAmount(n, stats.currencySymbol ?? '');

  return (
    <View style={{ gap: 32 }}>
      <View>
        <MonthlySummary
          eyebrow={summaryEyebrow}
          netLabel="Net for the period"
          netValue={formatActiveMoney(Math.abs(stats.balance))}
          netRaw={stats.balance}
          netChange={
            prevStats.income || prevStats.expenses ? stats.balance - prevStats.balance : null
          }
          comparedWith={previousLabel}
          income={stats.income}
          incomeDeltaPct={summaryDeltas.income}
          expenses={stats.expenses}
          expensesDeltaPct={summaryDeltas.expenses}
          savingsRatePct={summaryDeltas.savings}
          prevSavingsRatePct={summaryDeltas.prevSavings}
          formatMoney={formatActiveMoney}
        />
        {showAllTime ? (
        <Text style={styles.allTime}>
          All time: {formatActiveMoney(allTime.income)} in, {formatActiveMoney(allTime.expenses)} out
        </Text>
        ) : null}
      </View>

      <Section title="Spending pace" subtitle="Tap the graph">
        {!hasEntries ? (
          <Empty msg="No entries in this period." />
        ) : (
          <SpendingPaceCard
            transactions={scopedTransactions}
            range={dateFilter}
            amountOf={getTransactionAmountForActiveView}
            formatMoney={formatActiveMoney}
            formatTick={formatTick}
            width={width - 24 * 2 - 16 * 2}
          />
        )}
      </Section>
    </View>
  );
}

const createStyles = (colors: any) =>
  StyleSheet.create({
    allTime: {
      fontFamily: fonts.body,
      fontSize: 13,
      color: colors.stone500,
      textAlign: 'center',
      marginTop: 12,
    },
  });
