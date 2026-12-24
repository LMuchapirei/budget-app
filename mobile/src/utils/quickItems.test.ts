import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Transaction } from '../types';
import { parseAmount, quickItems, recentEntries } from './quickItems';

let n = 0;
const tx = (description: string, date: string, over: Partial<Transaction> = {}): Transaction => ({
  id: String(++n), type: 'expense', amount: 5, description, category: 'Food', date, recurring: false, ledgerId: 'cash', ...over,
});
const today = '2026-12-24';
const names = (list: Transaction[], limit?: number) => quickItems(list, 'expense', today, limit).map((i) => i.name);

test('a new user sees common items', () => {
  assert.deepEqual(names([], 3), ['Groceries', 'Taxi', 'Electricity']);
  assert.equal(quickItems([], 'income', today)[0].name, 'Salary');
});

test('items used often and lately come first, with their latest category and account', () => {
  const list = [
    ...['2025-12-01', '2025-12-02', '2025-12-03'].map((d) => tx('Bread', d)),
    tx('Coffee', '2026-12-20'),
    tx('coffee ', '2026-12-23', { category: 'Other', ledgerId: 'bank' }),
    tx('Electricity', '2026-12-22', { category: 'Housing' }),
  ];
  const items = quickItems(list, 'expense', today);
  assert.deepEqual(items.slice(0, 3), [
    { name: 'coffee', category: 'Other', ledgerId: 'bank' },
    { name: 'Electricity', category: 'Housing', ledgerId: 'cash' },
    { name: 'Bread', category: 'Food', ledgerId: 'cash' },
  ]);
  assert.equal(items.filter((i) => i.name === 'Electricity').length, 1);
});

test('one-off, scheduled, transferred and other-type entries are not suggested', () => {
  const twice = (name: string, over: Partial<Transaction>) => [tx(name, today, over), tx(name, today, over)];
  const list = [
    tx('Sofa', today),
    ...twice('Bill', { recurring: true }),
    ...twice('Paid bill', { generatedFromRecurringId: 'x' }),
    ...twice('Move', { transferPairId: 'p' }),
    ...twice('Wage', { type: 'income' }),
  ];
  assert.deepEqual(names(list), names([]));
});

test('recent entries skip repeats', () => {
  const list = [tx('Bus', '2026-12-20'), tx('Bus', '2026-12-23'), tx('Bus', '2026-12-22', { amount: 7 }), tx('Tea', '2026-12-21')];
  assert.deepEqual(recentEntries(list, 'expense').map((t) => [t.description, t.amount]), [['Bus', 5], ['Bus', 7], ['Tea', 5]]);
});

test('amounts are read with either decimal mark', () => {
  assert.deepEqual(['12.50', '12,5', '1,250', '1,250.75', '.5', ' 7 '].map(parseAmount), [12.5, 12.5, 1250, 1250.75, 0.5, 7]);
  assert.deepEqual(['', '0', '-5', 'abc', '1.2.3', '1e5', '.'].map(parseAmount), Array(7).fill(null));
});
