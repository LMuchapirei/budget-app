import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { RecurringSchedule, ScheduledOccurrence, Transaction } from '../types';
import { dayLabel, dueLabel, leftToSpend } from './leftToSpend';
import { deriveScheduledOccurrences, parseISODate } from './recurring';

let n = 0;
const tx = (over: Partial<Transaction>): Transaction => ({
  id: String(++n), type: 'expense', amount: 10, description: 'x', category: 'Food', date: '2026-12-10', recurring: false, ledgerId: 'cash', ...over,
});
const repeat = (over: Partial<Transaction>, schedule: Partial<RecurringSchedule> = {}) =>
  tx({ recurring: true, recurringSchedule: { frequency: 'monthly', interval: 1, startDate: over.date!, postMode: 'confirm', ...schedule }, ...over });
const today = '2026-12-24';
const run = (transactions: Transaction[]) => {
  const { occurrences, autoConfirmTransactions } = deriveScheduledOccurrences(transactions, [], parseISODate(today));
  return leftToSpend({
    transactions: [...autoConfirmTransactions, ...transactions], occurrences,
    amountOf: (t) => t.amount, occurrenceAmount: (o: ScheduledOccurrence) => o.amount,
    isSavings: (id) => id === 'savings', today,
  });
};

test('takes spending, savings and unpaid bills from money in and still to come', () => {
  const pair = { transferPairId: 'p', category: 'Transfer', amount: 50 };
  const result = run([
    tx({ type: 'income', amount: 500 }),
    tx({ type: 'income', amount: 999, date: '2026-11-30' }),
    tx({ amount: 120 }),
    tx({ ...pair, transferDirection: 'out' }),
    tx({ ...pair, type: 'income', ledgerId: 'savings', transferDirection: 'in' }),
    repeat({ type: 'income', amount: 1000, date: '2026-10-28' }, { postMode: 'auto' }),
    repeat({ amount: 65, date: '2026-10-20' }),
    repeat({ amount: 40, date: '2026-10-29' }),
  ]);
  // Late bills count: 29 Nov and 20 Dec are unpaid, and 29 Dec is still to come.
  assert.deepEqual(result, {
    until: '2026-12-31', received: 500, stillToCome: 1000, spent: 120, billsToPay: 145, saved: 50, left: 1185, hasIncome: true,
  });
});

test('a new recurring bill is not counted as both spent and still to pay', () => {
  const { spent, billsToPay } = run([repeat({ amount: 30, date: today })]);
  assert.deepEqual([spent, billsToPay], [30, 0]);
});

test('moving money between everyday accounts changes nothing, and savings can be taken back', () => {
  const out = tx({ transferPairId: 'p', ledgerId: 'savings', amount: 25 });
  const back = tx({ transferPairId: 'p', type: 'income', ledgerId: 'cash', amount: 25 });
  assert.equal(run([tx({ transferPairId: 'q' }), tx({ transferPairId: 'q', type: 'income', ledgerId: 'bank' })]).left, 0);
  assert.equal(run([tx({ type: 'income', amount: 100 }), out, back]).left, 125);
});

test('says when there is no income to work from', () => {
  const { hasIncome, left } = run([tx({ amount: 20 })]);
  assert.deepEqual([hasIncome, left], [false, -20]);
});

test('labels days the way people say them', () => {
  assert.deepEqual([0, 1, 4, -1, -4].map(dueLabel), ['Today', 'Tomorrow', 'In 4 days', '1 day late', '4 days late']);
  assert.deepEqual(['2026-12-24', '2026-12-23', '2026-12-21', '2025-12-21'].map((d) => dayLabel(d, today)), [
    'Today', 'Yesterday', 'Mon 21 Dec', 'Sun 21 Dec 2025',
  ]);
});
