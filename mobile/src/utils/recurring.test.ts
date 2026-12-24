import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { RecurringSchedule, Transaction } from '../types';
import { deriveScheduledOccurrences, parseISODate } from './recurring';

const entry = (date: string, schedule: Partial<RecurringSchedule> = {}): Transaction => ({
  id: 'pay', type: 'income', amount: 1000, description: 'Salary', category: 'Salary', date, recurring: true, ledgerId: 'l1',
  recurringSchedule: { frequency: 'monthly', interval: 1, startDate: date, postMode: 'auto', ...schedule },
});
const derive = (t: Transaction, today: string) => deriveScheduledOccurrences([t], [], parseISODate(today));

test('an auto-posted entry is its own first payment, not posted a second time', () => {
  const { autoConfirmTransactions, occurrences, recordsToPersist } = derive(entry('2026-12-24'), '2026-12-24');
  assert.deepEqual(autoConfirmTransactions, []);
  assert.deepEqual([occurrences[0].status, occurrences[0].confirmedTransactionId], ['confirmed', 'pay']);
  assert.deepEqual(recordsToPersist.map((r) => [r.id, r.status]), [['pay:2026-12-24', 'confirmed']]);
});

test('later payments are still posted once each', () => {
  const posted = derive(entry('2026-12-01', { frequency: 'weekly' }), '2026-12-15').autoConfirmTransactions;
  assert.deepEqual(posted.map((t) => t.date), ['2026-12-08', '2026-12-15']);
});

test('a schedule starting after the saved entry posts its first due date', () => {
  const posted = derive(entry('2026-12-10', { startDate: '2026-12-20' }), '2026-12-24').autoConfirmTransactions;
  assert.deepEqual(posted.map((t) => t.date), ['2026-12-20']);
});

test('a first bill that needs confirming still shows as due', () => {
  const { occurrences, autoConfirmTransactions } = derive(entry('2026-12-24', { postMode: 'confirm' }), '2026-12-24');
  assert.deepEqual([occurrences[0].status, autoConfirmTransactions.length], ['due-today', 0]);
});
