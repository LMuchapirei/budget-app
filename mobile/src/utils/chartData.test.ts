import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Transaction } from '../types';
import {
  comparisonRange, monthlyTotals, niceScale, projectBalance, spendingPace, typicalOtherSpending,
} from './chartData';
import { formatCompactCurrencyAmount } from './currency';

const tx = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction => ({
  id: `${date}${amount}${Math.random()}`, type: 'expense', amount, description: 'x', category: 'Food', date, recurring: false, ...over,
});
const amountOf = (t: Transaction) => t.amount;
const range = (startDate: string, endDate: string) => ({ startDate, endDate });

test('axis ticks are round, evenly spaced and labelled truthfully', () => {
  assert.deepEqual(niceScale([2900]).ticks, [0, 1000, 2000, 3000]);
  assert.deepEqual(niceScale([1450]).ticks, [0, 500, 1000, 1500]);
  assert.deepEqual(niceScale([]).ticks[0], 0);
  assert.deepEqual(niceScale([-300, 900]).ticks, [-500, 0, 500, 1000]);
  for (const max of [0.4, 3, 7, 99, 101, 840, 12345, 9.9e6]) {
    const { ticks, min, max: top } = niceScale([max]);
    const labels = ticks.map((t) => formatCompactCurrencyAmount(t, '$'));
    assert.equal(new Set(labels).size, ticks.length, labels.join());
    assert.ok(min === 0 && top >= max && ticks.length <= 6);
  }
  assert.equal(formatCompactCurrencyAmount(1450, '$'), '$1.5k');
  assert.equal(formatCompactCurrencyAmount(2000, '$'), '$2k');
  assert.equal(formatCompactCurrencyAmount(999999, '$'), '$1m');
});

test('compares the same days of the month before', () => {
  assert.deepEqual(comparisonRange(range('2026-12-01', '2026-12-24')), range('2026-11-01', '2026-11-24'));
  assert.deepEqual(comparisonRange(range('2026-11-01', '2026-11-30')), range('2026-10-01', '2026-10-31'));
  assert.deepEqual(comparisonRange(range('2026-03-01', '2026-03-30')), range('2026-02-01', '2026-02-28'));
  assert.deepEqual(comparisonRange(range('2026-01-01', '2026-03-31')), range('2025-10-01', '2025-12-31'));
  assert.deepEqual(comparisonRange(range('2026-12-10', '2026-12-16')), range('2026-12-03', '2026-12-09'));
});

test('pace runs to the end of the month but stops at today', () => {
  const list = [tx('2026-12-01', 100), tx('2026-12-03', 5), tx('2026-11-02', 40), tx('2026-11-30', 60),
    tx('2026-12-02', 999, { type: 'income' }), tx('2026-12-02', 999, { transferPairId: 'p' })];
  const pace = spendingPace(list, range('2026-12-01', '2026-12-03'), amountOf, '2026-12-03');
  assert.equal(pace.days.length, 31);
  assert.deepEqual(pace.current.slice(0, 4), [100, 100, 105, null]);
  assert.deepEqual(pace.previous!.slice(0, 2), [0, 40]);
  assert.equal(pace.previous![29], 100);
  assert.equal(pace.previous![30], null);
  assert.equal(spendingPace(list.slice(0, 2), range('2026-12-01', '2026-12-03'), amountOf, '2026-12-03').previous, null);
});

test('quiet months are kept, months before the first entry are not', () => {
  const list = [tx('2026-09-05', 10), tx('2026-11-05', 30), tx('2026-12-30', 99)];
  assert.deepEqual(monthlyTotals(list, amountOf, '2026-12-24').map((m) => [m.month, m.expenses]),
    [['2026-09', 10], ['2026-10', 0], ['2026-11', 30], ['2026-12', 0]]);
});

test('other spending leaves out bills, transfers and the unfinished month', () => {
  const list = [
    tx('2026-11-01', 400, { category: 'Housing', recurring: true }), tx('2026-10-01', 400, { category: 'Housing' }),
    tx('2026-12-01', 400, { category: 'Housing', generatedFromRecurringId: 'r' }),
    tx('2026-10-05', 60), tx('2026-11-05', 40), tx('2026-12-05', 500), tx('2026-11-06', 70, { transferPairId: 'p' }),
  ];
  assert.deepEqual(typicalOtherSpending(list, amountOf, '2026-12-24'), { monthly: 50, months: 2 });
  assert.deepEqual(typicalOtherSpending([tx('2026-12-05', 5)], amountOf, '2026-12-24'), { monthly: 0, months: 0 });
});

test('projection starts at the real balance', () => {
  const result = projectBalance(1000, [{ date: '2027-01-01', signedAmount: -400 }, { date: '2027-01-25', signedAmount: 900 }], 100, '2026-12-24', 2);
  assert.deepEqual(result.dates, ['2026-12-24', '2027-01-24', '2027-02-24']);
  assert.deepEqual(result.scheduledOnly, [1000, 600, 1500]);
  assert.deepEqual(result.withOtherSpending, [1000, 500, 1300]);
});
