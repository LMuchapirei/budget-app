import type { Transaction } from '../types';
import { addMonthsClamped, formatISODate, parseISODate } from './recurring';

export interface DateRange {
  startDate: string;
  endDate: string;
}

const isRealMovement = (t: Transaction) => !t.transferPairId;
const daysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate();

export function addDays(iso: string, days: number): string {
  const date = parseISODate(iso);
  return formatISODate(new Date(date.getFullYear(), date.getMonth(), date.getDate() + days));
}

export function dayCount({ startDate, endDate }: DateRange): number {
  const ms = parseISODate(endDate).getTime() - parseISODate(startDate).getTime();
  // Rounded because a day is 23 or 25 hours long when the clocks change.
  return Math.max(1, Math.round(ms / 86400000) + 1);
}

/** Axis from zero (or below) to a round number, in round steps. */
export function niceScale(values: number[], targetSteps = 4): { min: number; max: number; ticks: number[] } {
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values);
  const span = high - low || 1;
  const rough = span / targetSteps;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough * 0.999) ?? 10 * power;
  const first = Math.floor(low / step + 1e-9);
  const last = Math.max(first + 1, Math.ceil(high / step - 1e-9));
  const ticks = Array.from({ length: last - first + 1 }, (_, i) => Number(((first + i) * step).toPrecision(12)));
  return { min: ticks[0], max: ticks[ticks.length - 1], ticks };
}

/**
 * The fair period to compare with. Ranges starting on the 1st compare with the
 * same days of the month(s) before, so paydays and rent line up. Anything else
 * compares with the same number of days immediately before.
 */
export function comparisonRange(range: DateRange): DateRange {
  const start = parseISODate(range.startDate);
  const end = parseISODate(range.endDate);
  if (start.getDate() === 1) {
    const months =
      (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth() + 1;
    const wholeMonth = end.getDate() === daysInMonth(end.getFullYear(), end.getMonth());
    const endMonth = new Date(end.getFullYear(), end.getMonth() - months, 1);
    const lastDay = daysInMonth(endMonth.getFullYear(), endMonth.getMonth());
    return {
      startDate: formatISODate(new Date(start.getFullYear(), start.getMonth() - months, 1)),
      endDate: formatISODate(
        new Date(
          endMonth.getFullYear(),
          endMonth.getMonth(),
          wholeMonth ? lastDay : Math.min(end.getDate(), lastDay),
        ),
      ),
    };
  }
  return { startDate: addDays(range.startDate, -dayCount(range)), endDate: addDays(range.startDate, -1) };
}

export interface SpendingPace {
  /** Date for each point on the axis. */
  days: string[];
  /** Running total. Null for days that have not happened yet. */
  current: (number | null)[];
  /** The comparison period lined up day by day. Null when it has no spending. */
  previous: (number | null)[] | null;
}

/** Spending added up day by day, next to the period before. */
export function spendingPace(
  transactions: Transaction[],
  range: DateRange,
  amountOf: (t: Transaction) => number,
  today: string,
): SpendingPace {
  const byDay = new Map<string, number>();
  for (const t of transactions) {
    if (t.type !== 'expense' || !isRealMovement(t)) continue;
    byDay.set(t.date, (byDay.get(t.date) ?? 0) + amountOf(t));
  }

  const start = parseISODate(range.startDate);
  const singleMonth = start.getDate() === 1 && range.startDate.slice(0, 7) === range.endDate.slice(0, 7);
  // One month is always drawn to its last day, so the shape reads as progress.
  const length = singleMonth ? daysInMonth(start.getFullYear(), start.getMonth()) : dayCount(range);
  const lastShown = range.endDate < today ? range.endDate : today;

  const running = (from: string, count: number, until: string) => {
    let total = 0;
    return Array.from({ length: count }, (_, i) => {
      const day = addDays(from, i);
      if (day > until) return null;
      total += byDay.get(day) ?? 0;
      return total;
    });
  };

  const before = comparisonRange(range);
  const beforeStart = parseISODate(before.startDate);
  const beforeEnd = singleMonth
    ? formatISODate(new Date(beforeStart.getFullYear(), beforeStart.getMonth() + 1, 0))
    : before.endDate;
  const previous = running(before.startDate, length, beforeEnd);

  return {
    days: Array.from({ length }, (_, i) => addDays(range.startDate, i)),
    current: running(range.startDate, length, lastShown),
    previous: previous.some((value) => value) ? previous : null,
  };
}

export interface MonthTotals {
  month: string;
  income: number;
  expenses: number;
}

/** Calendar months up to now. Quiet months stay in, as zeros. */
export function monthlyTotals(
  transactions: Transaction[],
  amountOf: (t: Transaction) => number,
  today: string,
  count = 6,
): MonthTotals[] {
  const now = parseISODate(today);
  const months = Array.from({ length: count }, (_, i) => ({
    month: formatISODate(new Date(now.getFullYear(), now.getMonth() - count + 1 + i, 1)).slice(0, 7),
    income: 0,
    expenses: 0,
  }));
  const byKey = new Map(months.map((m) => [m.month, m]));
  let earliest = months[count - 1].month;
  for (const t of transactions) {
    if (!isRealMovement(t) || t.date > today) continue;
    const key = t.date.slice(0, 7);
    if (key < earliest) earliest = key;
    const month = byKey.get(key);
    if (month) month[t.type === 'income' ? 'income' : 'expenses'] += amountOf(t);
  }
  return months.filter((m) => m.month >= earliest);
}

/**
 * Average monthly spending that no schedule covers, from up to three finished
 * months. Scheduled bills are left out, including ones typed in by hand, since
 * the projection already counts them.
 */
export function typicalOtherSpending(
  transactions: Transaction[],
  amountOf: (t: Transaction) => number,
  today: string,
): { monthly: number; months: number } {
  const past = transactions.filter((t) => t.date <= today && isRealMovement(t));
  if (past.length === 0) return { monthly: 0, months: 0 };
  const now = parseISODate(today);
  const key = (back: number) =>
    formatISODate(new Date(now.getFullYear(), now.getMonth() - back, 1)).slice(0, 7);
  const firstMonth = past.reduce((min, t) => (t.date < min ? t.date : min), today).slice(0, 7);
  const window = [1, 2, 3].map(key).filter((month) => month >= firstMonth);
  if (window.length === 0) return { monthly: 0, months: 0 };

  const bills = transactions.filter((t) => t.recurring && t.type === 'expense');
  const isBill = (t: Transaction) =>
    Boolean(t.recurring || t.generatedFromRecurringId) ||
    bills.some(
      (bill) =>
        bill.category === t.category &&
        Math.abs(amountOf(bill) - amountOf(t)) <= amountOf(bill) * 0.15,
    );
  const total = past
    .filter((t) => t.type === 'expense' && window.includes(t.date.slice(0, 7)) && !isBill(t))
    .reduce((sum, t) => sum + amountOf(t), 0);
  return { monthly: total / window.length, months: window.length };
}

export interface ProjectedBalance {
  /** ISO date of each point; the first is today. */
  dates: string[];
  scheduledOnly: number[];
  withOtherSpending: number[];
}

export function projectBalance(
  balance: number,
  upcoming: { date: string; signedAmount: number }[],
  otherMonthlySpending: number,
  today: string,
  months = 12,
): ProjectedBalance {
  const start = parseISODate(today);
  const dates = Array.from({ length: months + 1 }, (_, i) => formatISODate(addMonthsClamped(start, i)));
  const scheduledOnly = dates.map((date, i) =>
    i === 0
      ? balance
      : balance + upcoming.reduce((sum, item) => (item.date <= date ? sum + item.signedAmount : sum), 0),
  );
  return {
    dates,
    scheduledOnly,
    withOtherSpending: scheduledOnly.map((value, i) => value - otherMonthlySpending * i),
  };
}
