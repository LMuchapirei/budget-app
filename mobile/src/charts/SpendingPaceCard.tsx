import React, { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { Legend } from '../components/ui/Layout';
import { useTheme } from '../context/ThemeContext';
import { fonts } from '../theme';
import type { DateRange } from '../utils/chartData';
import { comparisonRange, spendingPace } from '../utils/chartData';
import { formatISODate, parseISODate } from '../utils/recurring';
import type { Transaction } from '../types';
import { LineChart } from './LineChart';
import { createLookStyles } from '../lookStyles';

const shortDate = (iso: string) =>
  parseISODate(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

interface SpendingPaceCardProps {
  transactions: Transaction[];
  range: DateRange;
  amountOf: (t: Transaction) => number;
  formatMoney: (n: number) => string;
  formatTick: (n: number) => string;
  width: number;
}

/** Answers one question: am I spending faster or slower than last time? */
export function SpendingPaceCard({
  transactions,
  range,
  amountOf,
  formatMoney,
  formatTick,
  width,
}: SpendingPaceCardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const today = formatISODate(new Date());
  const pace = useMemo(
    () => spendingPace(transactions, range, amountOf, today),
    [transactions, range, amountOf, today],
  );
  const latest = Math.max(0, pace.current.findLastIndex((v) => v !== null));
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => setPicked(null), [range.startDate, range.endDate]);

  const index = Math.min(picked ?? latest, pace.days.length - 1);
  const spent = pace.current[index];
  // A 31st has no partner in a 30-day month: use that month's final total.
  const before = pace.previous
    ? pace.previous[index] ?? pace.previous.findLast((v) => v !== null) ?? null
    : null;
  const previousRange = comparisonRange(range);
  const wholeMonth = range.startDate.endsWith('-01') && range.startDate.slice(0, 7) === range.endDate.slice(0, 7);
  const monthName = (iso: string) =>
    parseISODate(iso).toLocaleDateString('en-US', { month: 'long' });
  const currentLabel = wholeMonth ? monthName(range.startDate) : 'This period';
  const previousLabel = wholeMonth ? monthName(previousRange.startDate) : 'Period before';

  let comparison = `No spending recorded for ${wholeMonth ? previousLabel : 'the period before'} to compare with.`;
  if (before !== null) {
    if (spent === null) {
      comparison = `${previousLabel} had reached ${formatMoney(before)} by this day.`;
    } else {
      const gap = spent - before;
      const same = Math.abs(gap) < 0.005;
      const other = wholeMonth ? `by the same day in ${previousLabel}` : 'at this point in the period before';
      comparison = same
        ? `The same as ${other}.`
        : `${formatMoney(Math.abs(gap))} ${gap > 0 ? 'more' : 'less'} than ${other}.`;
    }
  }

  return (
    <View style={styles.card}>
      <Text style={styles.headline} accessibilityLiveRegion="polite">
        {spent === null
          ? `${shortDate(pace.days[index])} is still to come`
          : `${formatMoney(spent)} spent by ${shortDate(pace.days[index])}`}
      </Text>
      <Text style={styles.copy}>{comparison}</Text>
      <LineChart
        width={width}
        height={210}
        accessibilityLabel="Spending so far, day by day. Tap to pick a day."
        labels={pace.days.map(shortDate)}
        selected={index}
        onSelect={setPicked}
        formatTick={formatTick}
        series={[
          { values: pace.current, color: colors.rust },
          ...(pace.previous
            ? [{ values: pace.previous, color: colors.stone400, muted: true }]
            : []),
        ]}
      />
      {pace.previous ? (
        <View style={styles.legend}>
          <Legend color={colors.rust} label={currentLabel} />
          <Legend color={colors.stone400} label={previousLabel} />
        </View>
      ) : null}
    </View>
  );
}

const createStyles = (colors: any) =>
  createLookStyles(colors, {
    card: {
      backgroundColor: colors.cream,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      padding: 16,
      gap: 6,
    },
    headline: { fontFamily: fonts.bodySemibold, fontSize: 15, color: colors.ink },
    copy: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.stone500, marginBottom: 6 },
    legend: { flexDirection: 'row', gap: 18, justifyContent: 'center', marginTop: 6 },
  });
