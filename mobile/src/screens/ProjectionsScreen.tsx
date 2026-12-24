import React, { useMemo, useState } from 'react';
import { View, Text, useWindowDimensions } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { useBudget } from '../context/BudgetContext';
import { LineChart } from '../charts/LineChart';
import { Section, Empty, Legend } from '../components/ui/Layout';
import { fonts } from '../theme';
import type { Transaction } from '../types';
import { projectBalance, typicalOtherSpending } from '../utils/chartData';
import {
  deriveScheduledOccurrences,
  formatDisplayDate,
  formatISODate,
  getFrequencyLabel,
  getNextOccurrenceDate,
  normalizeRecurringSchedule,
  isFirstPayment,
  getRecurringDescription,
} from '../utils/recurring';
import { ScheduleRow } from '../components/ScheduleRow';
import { dueLabel } from '../utils/leftToSpend';
import { createLookStyles } from '../lookStyles';

export function ProjectionsScreen() {
  const { colors, look } = useTheme();
  const modern = look === 'modern';
  const {
    transactions,
    transactionEditHistory,
    scheduledOccurrenceRecords,
    ledgers,
    ledgerBalance,
    reportingCurrency,
    formatReportingMoney,
    formatCompactMoney,
    convertAmountToReporting,
  } = useBudget();
  const { width } = useWindowDimensions();

  const styles = useMemo(() => createStyles(colors), [colors]);
  const recurring = transactions.filter((t) => t.recurring && !t.generatedFromRecurringId);
  const upcoming = useMemo(
    () =>
      deriveScheduledOccurrences(
        transactions,
        scheduledOccurrenceRecords,
        new Date(),
        { pastDays: 0, futureDays: 365 },
      ).occurrences.filter((occurrence) => occurrence.recordStatus !== 'skipped' && occurrence.recordStatus !== 'confirmed'),
    [scheduledOccurrenceRecords, transactions],
  )
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const ledgerCurrencyCode = (ledgerId?: string | null) =>
    ledgers.find((ledger) => ledger.id === ledgerId)?.currencyCode ?? reportingCurrency.code;

  const amountInReportingCurrency = (amount: number, ledgerId?: string | null) =>
    convertAmountToReporting(amount, ledgerCurrencyCode(ledgerId)).amount;

  const today = formatISODate(new Date());
  const amountOf = (t: Transaction) => amountInReportingCurrency(t.amount, t.ledgerId);

  const projection = useMemo(() => {
    const balance = ledgers
      .filter((ledger) => !ledger.archived)
      .reduce(
        (sum, ledger) => sum + convertAmountToReporting(ledgerBalance(ledger.id), ledger.currencyCode).amount,
        0,
      );
    const other = typicalOtherSpending(transactions, amountOf, today);
    return {
      other,
      ...projectBalance(
        balance,
        upcoming
          // The first payment is the saved entry itself, already in the balance.
          .filter((occurrence) => !isFirstPayment(occurrence.source, occurrence.originalDueDate))
          .map((occurrence) => ({
          date: occurrence.dueDate,
          signedAmount: amountInReportingCurrency(
            occurrence.type === 'income' ? occurrence.amount : -occurrence.amount,
            occurrence.source.ledgerId,
          ),
        })),
        other.monthly,
        today,
      ),
    };
  }, [convertAmountToReporting, ledgerBalance, ledgers, today, transactions, upcoming]);

  const [picked, setPicked] = useState<number | null>(null);
  const last = projection.dates.length - 1;
  const index = picked ?? last;
  const monthly = (projection.withOtherSpending[last] - projection.withOtherSpending[0]) / last;
  const runsOut = projection.withOtherSpending.findIndex((value) => value < 0);
  const monthYear = (iso: string) =>
    new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const signed = (value: number) => `${value < 0 ? '-' : ''}${formatReportingMoney(Math.abs(value))}`;

  const chartW = width - 24 * 2 - 16 * 2;
  const positive = monthly >= 0;

  const formatReportingDelta = (value: number) => {
    if (value === 0) return formatReportingMoney(0);
    return `${value > 0 ? '+' : '-'}${formatReportingMoney(Math.abs(value))}`;
  };

  const formatEditDate = (iso: string) =>
    new Date(iso).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });

  return (
    <View style={{ gap: 32 }}>
      <View style={styles.heroDark}>
        <Text style={styles.heroEyebrow}>{modern ? 'If things carry on like this' : 'Recurring outlook'}</Text>
        <Text style={styles.heroTitle}>
          About{' '}
          <Text style={[styles.heroEm, { color: positive ? '#9BC4A8' : '#D89992' }]}>
            {formatReportingMoney(Math.abs(monthly))}
          </Text>{' '}
          {positive ? 'left over each month' : 'short each month'}
        </Text>
        <Text style={styles.heroBody}>
          {recurring.length} scheduled {recurring.length === 1 ? 'item' : 'items'}
          {projection.other.months > 0
            ? `, plus your usual ${formatReportingMoney(projection.other.monthly)} a month of other spending (average of the last ${projection.other.months === 1 ? 'month' : `${projection.other.months} months`}).`
            : '. Other spending is not counted yet: it needs one finished month of entries.'}
        </Text>
      </View>

      <Section title="Next 12 months" subtitle="Tap the graph">
        {recurring.length === 0 ? (
          <Empty msg="Create a recurring schedule to see projections here." />
        ) : (
          <View style={styles.card}>
            <Text style={styles.chartHeadline} accessibilityLiveRegion="polite">
              {index === 0
                ? `${signed(projection.withOtherSpending[0])} today`
                : `About ${signed(projection.withOtherSpending[index])} by ${monthYear(projection.dates[index])}`}
            </Text>
            <Text style={styles.chartCopy}>
              {runsOut > 0
                ? `At this rate your money runs out around ${monthYear(projection.dates[runsOut])}.`
                : 'Estimated total balance across your accounts. Only scheduled income is counted.'}
            </Text>
            <LineChart
              width={chartW}
              height={230}
              accessibilityLabel="Estimated balance for the next 12 months. Tap to pick a month."
              labels={projection.dates.map((iso, i) =>
                i === 0
                  ? 'Now'
                  : new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', { month: 'short' }),
              )}
              selected={index}
              onSelect={setPicked}
              formatTick={formatCompactMoney}
              series={[
                { values: projection.withOtherSpending, color: colors.rust },
                ...(projection.other.monthly > 0
                  ? [{ values: projection.scheduledOnly, color: colors.stone400, muted: true }]
                  : []),
              ]}
            />
            {projection.other.monthly > 0 ? (
              <View style={styles.legendWrapper}>
                <Legend color={colors.rust} label="With usual spending" />
                <Legend color={colors.stone400} label="Scheduled items only" />
              </View>
            ) : null}
          </View>
        )}
      </Section>

      <Section
        title={modern ? 'Coming up' : 'Schedule Calendar'}
        subtitle={modern ? undefined : `${upcoming.slice(0, 8).length} upcoming in ${reportingCurrency.code}`}
      >
        {upcoming.length === 0 ? (
          <Empty msg="No upcoming recurring due dates." />
        ) : modern ? (
          <View style={styles.listCard}>
            {upcoming.slice(0, 8).map((occurrence, index) => (
              <ScheduleRow
                key={occurrence.id}
                source={occurrence.source}
                first={index === 0}
                meta={[
                  dueLabel(occurrence.daysUntilDue),
                  formatDisplayDate(occurrence.dueDate),
                  occurrence.status === 'postponed' ? 'Postponed' : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
                amount={formatReportingMoney(
                  amountInReportingCurrency(occurrence.amount, occurrence.source.ledgerId),
                )}
              />
            ))}
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {upcoming.slice(0, 8).map((occurrence) => {
              const reportingAmount = amountInReportingCurrency(
                occurrence.amount,
                occurrence.source.ledgerId,
              );
              return (
                  <View key={occurrence.id} style={styles.calendarCard}>
                  <View style={styles.datePill}>
                    <Text style={styles.dateMonth}>
                      {formatMonth(occurrence.dueDate)}
                    </Text>
                    <Text style={styles.dateDay}>{formatDay(occurrence.dueDate)}</Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.recurringTitle} numberOfLines={2}>
                      {occurrence.source.description}
                    </Text>
                    <Text style={styles.recurringMeta} numberOfLines={2}>
                      {occurrence.source.category} - {getRecurringDescription(occurrence.source)}
                      {occurrence.status === 'postponed' ? ' - postponed' : ''}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.recurringAmount,
                      { color: occurrence.type === 'income' ? colors.moss : colors.clay },
                    ]}
                  >
                    {occurrence.type === 'income' ? '+' : '-'}
                    {formatReportingMoney(reportingAmount)}
                  </Text>
                </View>
              );
            })}
          </View>
        )}
      </Section>

      <Section title={modern ? 'Everything that repeats' : 'Recurring Items'} subtitle={modern ? String(recurring.length) : `${recurring.length} schedules in ${reportingCurrency.code}`}>
        {recurring.length === 0 ? (
          <Empty msg="No recurring transactions yet." />
        ) : modern ? (
          <View style={styles.listCard}>
            {recurring.map((t, index) => {
              const schedule = normalizeRecurringSchedule(t);
              const nextDue = schedule?.paused
                ? null
                : upcoming.find((occurrence) => occurrence.source.id === t.id)?.dueDate ?? getNextOccurrenceDate(t);
              return (
                <ScheduleRow
                  key={t.id}
                  source={t}
                  first={index === 0}
                  meta={[
                    getFrequencyLabel(schedule),
                    schedule?.paused ? 'Paused' : nextDue ? `next ${formatDisplayDate(nextDue)}` : 'Finished',
                    schedule?.endDate ? `until ${formatDisplayDate(schedule.endDate)}` : '',
                    schedule?.reminderDaysBefore ? `reminder ${schedule.reminderDaysBefore}d before` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  amount={formatReportingMoney(amountInReportingCurrency(t.amount, t.ledgerId))}
                />
              );
            })}
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {recurring.map((t) => {
              const nextDue = t.recurringSchedule?.paused
                ? null
                : upcoming.find((occurrence) => occurrence.source.id === t.id)?.dueDate ?? getNextOccurrenceDate(t);
              const reportingAmount = amountInReportingCurrency(t.amount, t.ledgerId);
              return (
                <View key={t.id} style={styles.recurringCard}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.recurringTitle} numberOfLines={2}>{t.description}</Text>
                    <Text style={styles.recurringMeta} numberOfLines={2}>
                      {getRecurringDescription(t)}
                      {t.recurringSchedule?.paused ? ' - paused' : ''}
                      {nextDue ? ` - next ${formatDisplayDate(nextDue)}` : ''}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.recurringAmount,
                      { color: t.type === 'income' ? colors.moss : colors.clay },
                    ]}
                  >
                    {t.type === 'income' ? '+' : '-'}
                    {formatReportingMoney(reportingAmount)}
                  </Text>
                </View>
              );
            })}
          </View>
        )}
      </Section>

      <Section
        title={modern ? 'Changes to your plan' : 'Projection Edit Trail'}
        subtitle={modern ? undefined : `${transactionEditHistory.length} edits in ${reportingCurrency.code}`}
      >
        {transactionEditHistory.length === 0 ? (
          <Empty msg="Edited recurring transactions will show their projection impact here." />
        ) : (
          <View style={{ gap: 10 }}>
            {transactionEditHistory.slice(0, 12).map((edit) => {
              const monthlyDelta = amountInReportingCurrency(
                edit.projectionMonthlyDelta,
                edit.after.ledgerId,
              );
              const annualDelta = amountInReportingCurrency(
                edit.projectionAnnualDelta,
                edit.after.ledgerId,
              );
              const deltaColor =
                monthlyDelta > 0
                  ? colors.moss
                  : monthlyDelta < 0
                  ? colors.clay
                  : colors.stone500;
              const changedName = edit.before.description !== edit.after.description;
              const title = changedName
                ? `${edit.before.description} -> ${edit.after.description}`
                : edit.after.description;

              return (
                <View key={edit.id} style={styles.historyCard}>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={styles.historyTitle}>{title}</Text>
                    <Text style={styles.historyMeta}>
                      Edited {formatEditDate(edit.editedAt)}
                    </Text>
                    <Text style={styles.historyMeta}>
                      {edit.before.category} / {edit.after.category}
                    </Text>
                  </View>
                  <View style={styles.historyImpact}>
                    <Text style={[styles.historyDelta, { color: deltaColor }]}>
                      {formatReportingDelta(monthlyDelta)}
                    </Text>
                    <Text style={styles.historyImpactLabel}>monthly</Text>
                    <Text style={styles.historyAnnual}>
                      {formatReportingDelta(annualDelta)} yearly
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </Section>
    </View>
  );
}

function formatMonth(iso: string) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', { month: 'short' });
}

function formatDay(iso: string) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', { day: '2-digit' });
}

const createStyles = (colors: any) =>
  createLookStyles(colors, {
    listCard: {
      paddingHorizontal: 14,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      backgroundColor: colors.cream,
    },
    heroDark: {
      backgroundColor: colors.ink,
      borderRadius: 22,
      padding: 28,
      gap: 6,
    },
    heroEyebrow: {
      fontFamily: fonts.displayItalic,
      color: colors.paper,
      opacity: 0.65,
      letterSpacing: 2,
      fontSize: 11,
      textTransform: 'uppercase',
      marginBottom: 6,
    },
    heroTitle: {
      fontFamily: fonts.displayLight,
      color: colors.paper,
      fontSize: 26,
      lineHeight: 32,
    },
    heroEm: { fontFamily: fonts.displayItalic },
    heroBody: {
      fontFamily: fonts.body,
      color: colors.paper,
      opacity: 0.65,
      fontSize: 13,
      marginTop: 6,
    },
    card: {
      backgroundColor: colors.cream,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      padding: 16,
    },
    chartHeadline: { fontFamily: fonts.bodySemibold, fontSize: 15, color: colors.ink },
    chartCopy: {
      fontFamily: fonts.body,
      fontSize: 13,
      lineHeight: 18,
      color: colors.stone500,
      marginTop: 4,
      marginBottom: 10,
    },
    legendWrapper: { flexDirection: 'row', gap: 18, justifyContent: 'center', marginTop: 12 },
    calendarCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.cream,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      padding: 14,
      gap: 12,
    },
    datePill: {
      width: 50,
      borderRadius: 12,
      backgroundColor: colors.paper,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      alignItems: 'center',
      paddingVertical: 8,
    },
    dateMonth: {
      fontFamily: fonts.bodyMedium,
      fontSize: 10,
      color: colors.stone500,
      textTransform: 'uppercase',
      letterSpacing: 1,
    },
    dateDay: {
      fontFamily: fonts.displayLight,
      fontSize: 20,
      color: colors.ink,
      marginTop: 2,
    },
    recurringCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.cream,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      padding: 16,
      gap: 12,
    },
    recurringTitle: {
      fontFamily: fonts.display,
      fontSize: 15,
      color: colors.ink,
    },
    recurringMeta: {
      fontFamily: fonts.body,
      fontSize: 11,
      color: colors.stone500,
      marginTop: 2,
      lineHeight: 16,
    },
    recurringAmount: {
      fontFamily: fonts.displayLight,
      fontSize: 17,
      textAlign: 'right',
      maxWidth: 110,
    },
    historyCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.cream,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.borderSoft,
      padding: 16,
      gap: 12,
    },
    historyTitle: {
      fontFamily: fonts.display,
      fontSize: 15,
      color: colors.ink,
    },
    historyMeta: {
      fontFamily: fonts.body,
      fontSize: 11,
      color: colors.stone500,
    },
    historyImpact: {
      alignItems: 'flex-end',
      gap: 2,
    },
    historyDelta: {
      fontFamily: fonts.displayLight,
      fontSize: 17,
    },
    historyImpactLabel: {
      fontFamily: fonts.bodyMedium,
      fontSize: 10,
      color: colors.stone500,
      textTransform: 'uppercase',
      letterSpacing: 0.8,
    },
    historyAnnual: {
      fontFamily: fonts.body,
      fontSize: 10,
      color: colors.stone500,
    },
  });
