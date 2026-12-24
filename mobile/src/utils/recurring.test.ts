import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { RecurringSchedule, ScheduledOccurrenceRecord, Transaction } from '../types';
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

const saved = (date: string, status: ScheduledOccurrenceRecord['status']): ScheduledOccurrenceRecord => ({
  id: `pay:${date}`, sourceTransactionId: 'pay', originalDueDate: date, effectiveDueDate: date, status, notificationId: 'n1',
});

test('a reminder does not stop a payment from auto-posting, and it posts only once', () => {
  const source = entry('2026-11-24');
  const today = parseISODate('2026-12-24');
  const first = deriveScheduledOccurrences([source], [saved('2026-12-24', 'pending'), saved('2027-01-24', 'pending')], today);
  assert.deepEqual(first.autoConfirmTransactions.map((t) => t.date), ['2026-12-24']);
  assert.deepEqual(
    first.recordsToPersist.filter((r) => r.id !== 'pay:2026-11-24').map((r) => [r.id, r.status]),
    [['pay:2026-12-24', 'confirmed'], ['pay:2027-01-24', 'pending']],
  );
  const again = deriveScheduledOccurrences([...first.autoConfirmTransactions, source], first.recordsToPersist, today);
  assert.deepEqual([again.autoConfirmTransactions.length, again.recordsChanged], [0, false]);
});

test('a payment already posted is settled even if its record still says pending', () => {
  const source = entry('2026-11-24');
  const today = parseISODate('2026-12-24');
  const [child] = deriveScheduledOccurrences([source], [], today).autoConfirmTransactions;
  const { autoConfirmTransactions, occurrences } = deriveScheduledOccurrences([child, source], [saved('2026-12-24', 'pending')], today);
  assert.equal(autoConfirmTransactions.length, 0);
  assert.equal(occurrences.find((o) => o.dueDate === '2026-12-24')?.status, 'confirmed');
});

test('skipped, postponed and confirm-first payments are not auto-posted', () => {
  const today = parseISODate('2026-12-24');
  const posts = (source: Transaction, status: ScheduledOccurrenceRecord['status']) =>
    deriveScheduledOccurrences([source], [saved('2026-12-24', status)], today).autoConfirmTransactions.length;
  assert.equal(posts(entry('2026-11-24'), 'skipped'), 0);
  assert.equal(posts(entry('2026-11-24'), 'postponed'), 0);
  assert.equal(posts(entry('2026-11-24', { postMode: 'confirm' }), 'pending'), 0);
});
