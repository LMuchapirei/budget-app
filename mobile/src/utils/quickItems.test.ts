import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Transaction } from '../types';
import { groupDigits, parseAmount, plainAmount, pressKey, type PadKey, quickAmounts, quickItems, recentEntries } from './quickItems';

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

test('quick amounts suit the currency and include the ones used often', () => {
  const currencyOf = (id?: string) => (id === 'rand' ? 'ZAR' : 'USD');
  const often = (amount: number, ledgerId: string) => [1, 2, 3].map(() => tx('Tea', today, { amount, ledgerId }));
  const list = [...often(1.75, 'cash'), ...often(45, 'rand'), tx('Sofa', today, { amount: 333 }), tx('Sofa', today, { amount: 333 })];
  const usd = quickAmounts(list, 'expense', 'USD', currencyOf);
  assert.deepEqual([usd.amounts.slice(0, 4), usd.usual], [[0.5, 1, 1.75, 2], 1.75]);
  assert.ok(!usd.amounts.includes(45) && !usd.amounts.includes(333));
  const zar = quickAmounts(list, 'expense', 'ZAR', currencyOf);
  assert.deepEqual([zar.amounts.slice(0, 6), zar.usual], [[5, 10, 20, 30, 45, 50], 45]);
  assert.equal(quickAmounts([], 'income', 'USD', currencyOf).usual, 50);
  assert.deepEqual([5, 0.5, 1.75].map(plainAmount), ['5', '0.50', '1.75']);
});

test('the number pad only builds amounts that make sense', () => {
  const type = (keys: string, from = '') =>
    Array.from(keys).reduce((amount, k) => pressKey(amount, (k === '<' ? 'back' : k) as PadKey), from);
  assert.deepEqual(['12.50', '.5', '007', '1.2.3', '1.999', '12<', '<', '1234567890'].map((k) => type(k)), [
    '12.50', '0.5', '7', '1.23', '1.99', '1', '', '123456789',
  ]);
  assert.deepEqual(['', '5.', '1250.5', '1000000', '999'].map(groupDigits), ['', '5.', '1,250.5', '1,000,000', '999']);
  assert.equal(parseAmount(type('5.')), 5);
});
