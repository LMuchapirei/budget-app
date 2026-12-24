import type { ScheduledOccurrence, Transaction } from '../types';
import { formatISODate, isFirstPayment, parseISODate } from './recurring';

export interface LeftToSpend {
  /** Last day this covers: the end of the current month. */
  until: string;
  received: number;
  stillToCome: number;
  spent: number;
  billsToPay: number;
  /** Moved into savings accounts, less anything taken back out. */
  saved: number;
  left: number;
  /** Without any income there is nothing to subtract from. */
  hasIncome: boolean;
}

/** Whether a scheduled payment still has to happen. */
export function isOpen(occurrence: ScheduledOccurrence): boolean {
  return (
    occurrence.status !== 'confirmed' &&
    occurrence.status !== 'skipped' &&
    // The saved entry is that payment. Until its date comes, it is still a bill to remember.
    !(occurrence.daysUntilDue <= 0 && isFirstPayment(occurrence.source, occurrence.originalDueDate))
  );
}

/** What this month's money leaves after spending, saving and the bills still due. */
export function leftToSpend(input: {
  transactions: Transaction[];
  occurrences: ScheduledOccurrence[];
  amountOf: (t: Transaction) => number;
  occurrenceAmount: (o: ScheduledOccurrence) => number;
  isSavings: (ledgerId?: string) => boolean;
  today: string;
}): LeftToSpend {
  const now = parseISODate(input.today);
  const from = formatISODate(new Date(now.getFullYear(), now.getMonth(), 1));
  const until = formatISODate(new Date(now.getFullYear(), now.getMonth() + 1, 0));

  let received = 0;
  let spent = 0;
  let saved = 0;
  for (const t of input.transactions) {
    if (t.date < from || t.date > until) continue;
    const amount = input.amountOf(t);
    if (t.transferPairId) {
      if (input.isSavings(t.ledgerId)) saved += t.type === 'income' ? amount : -amount;
    } else if (t.type === 'income') {
      received += amount;
    } else {
      spent += amount;
    }
  }

  let stillToCome = 0;
  let billsToPay = 0;
  for (const o of input.occurrences) {
    // A first payment is among the transactions, so it is already counted.
    if (!isOpen(o) || o.dueDate > until || isFirstPayment(o.source, o.originalDueDate)) continue;
    if (o.type === 'expense') {
      // Includes late bills from last month: they still have to be paid.
      billsToPay += input.occurrenceAmount(o);
    } else if (o.dueDate >= from) {
      stillToCome += input.occurrenceAmount(o);
    }
  }

  return {
    until,
    received,
    stillToCome,
    spent,
    billsToPay,
    saved,
    left: received + stillToCome - spent - billsToPay - saved,
    hasIncome: received + stillToCome > 0,
  };
}

/** "Today", "In 4 days", "4 days late". */
export function dueLabel(daysUntilDue: number): string {
  if (daysUntilDue === 0) return 'Today';
  if (daysUntilDue === 1) return 'Tomorrow';
  if (daysUntilDue > 1) return `In ${daysUntilDue} days`;
  return daysUntilDue === -1 ? '1 day late' : `${-daysUntilDue} days late`;
}

/** Heading for a day in a list: "Today", "Yesterday", "Mon 21 Dec". */
export function dayLabel(iso: string, today: string): string {
  if (iso === today) return 'Today';
  const day = parseISODate(iso);
  const now = parseISODate(today);
  if (iso === formatISODate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))) return 'Yesterday';
  const text = day.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
  return day.getFullYear() === now.getFullYear() ? text : `${text} ${day.getFullYear()}`;
}
