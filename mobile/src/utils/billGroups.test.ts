import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ScheduledOccurrenceRecord, Transaction } from '../types';
import { groupBills } from './billGroups';
import { deriveScheduledOccurrences, parseISODate } from './recurring';

const today = '2026-12-24';
const repeat = (id: string, date: string, over: Partial<Transaction> = {}): Transaction => ({
  id, type: 'expense', amount: 10, description: id, category: 'Other', date, recurring: true, ledgerId: 'l1',
  recurringSchedule: { frequency: 'monthly', interval: 1, startDate: date, postMode: 'confirm' }, ...over,
});
const record = (id: string, due: string, status: ScheduledOccurrenceRecord['status'], to = due): ScheduledOccurrenceRecord => ({
  id: `${id}:${due}`, sourceTransactionId: id, originalDueDate: due, effectiveDueDate: to, status,
});

test('every scheduled payment appears once, in the right list', () => {
  const { occurrences } = deriveScheduledOccurrences(
    [
      repeat('late', '2026-10-20'), repeat('soon', '2026-10-28'), repeat('paid', '2026-10-05'), repeat('skip', '2026-10-06'),
      repeat('moved', '2026-10-22'), repeat('wage', '2026-10-25', { type: 'income' }), repeat('new', today), repeat('first', '2026-12-30'),
    ],
    [
      record('late', '2026-11-20', 'confirmed'), record('soon', '2026-11-28', 'confirmed'), record('paid', '2026-12-05', 'confirmed'),
      record('skip', '2026-12-06', 'skipped'), record('moved', '2026-12-22', 'postponed', '2026-12-29'), record('wage', '2026-11-25', 'confirmed'),
    ],
    parseISODate(today),
  );
  const groups = groupBills(occurrences, today);
  const { month, ...lists } = groups;
  assert.equal(Object.values(lists).flat().length, occurrences.length);
  assert.equal(new Set(Object.values(lists).flat().map((o) => o.id)).size, occurrences.length);
  const names = (list: typeof occurrences) => list.map((o) => o.source.id);
  assert.deepEqual(names(groups.late), ['late']);
  assert.deepEqual(names(groups.week), ['soon', 'moved', 'first']);
  assert.deepEqual(names(groups.skipped), ['skip']);
  // A bill saved today is its own payment; one saved for next week is still to come.
  assert.deepEqual(names(month.paid), ['new', 'paid']);
  assert.deepEqual(names(month.toPay), ['late', 'soon', 'moved', 'first']);
  assert.ok(groups.income.every((o) => o.source.id === 'wage'));
});
