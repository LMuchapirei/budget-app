import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ownEntries } from '../services/sharedBudgets/model';
import type { Budget, Transaction } from '../types';
import { cleanDetails, detailFacts, detailKind, forNextPayment, lastingDetails, listDetails } from './entryDetails';
import { deriveScheduledOccurrences, parseISODate } from './recurring';

let n = 0;
const tx = (description: string, over: Partial<Transaction> = {}): Transaction => ({
  id: String(++n), type: 'expense', amount: 20, description, category: 'Utilities', date: '2026-12-10', recurring: false, ledgerId: 'l1', ...over,
});
const money = (v: number) => `$${v.toFixed(2)}`;

test('each kind of entry gets the details that suit it', () => {
  const kinds = (list: [string, string][]) => list.map(([d, category]) => detailKind(tx(d, { category })));
  assert.deepEqual(
    kinds([['Electricity', 'Utilities'], ['ZESA', 'Other'], ['Medical cover', 'Health'], ['Fuel', 'Transport'], ['Term fees', 'Other'], ['Tino', 'School Fees'], ['Water bill', 'Utilities'], ['Rent', 'Housing']]),
    ['electricity', 'electricity', 'medical', 'fuel', 'school', 'school', 'account', 'account'],
  );
  assert.deepEqual(kinds([['Groceries', 'Food'], ['Power bank', 'Shopping'], ['Pharmacy', 'Health'], ['Parents', 'Gifts'], ['Bus fare', 'Transport']]), Array(5).fill(null));
  assert.equal(detailKind(tx('Electricity refund', { type: 'income' })), null);
});

test('numbers that do not change are remembered, and one-time ones are not', () => {
  const history = [
    tx('Electricity', { date: '2026-11-01', details: { meter: '111', token: 'A', units: '9' } }),
    tx('Electricity', { date: '2026-12-01', details: { token: 'B' } }),
    tx('Water', { details: { reference: 'W-1' } }),
  ];
  assert.deepEqual(lastingDetails(tx('electricity '), history), { meter: '111' });
  assert.deepEqual(lastingDetails(tx('ZESA'), history), { meter: '111' });
  assert.deepEqual(lastingDetails(tx('Water'), history), { reference: 'W-1' });
  assert.deepEqual(lastingDetails(tx('Internet'), history), {});
});

test('only filled-in details of the right kind are kept', () => {
  assert.deepEqual(cleanDetails(tx('Fuel'), { litres: ' 30 ', odometer: '', token: 'x' }), { litres: '30' });
  assert.equal(cleanDetails(tx('Lunch', { category: 'Food' }), { litres: '30' }), undefined);
  assert.deepEqual(listDetails(tx('Fuel', { details: { litres: '30', token: 'x' } })).map((d) => d.label), ['Litres']);
});

test('a repeated payment keeps the meter number but not the used token, note or photo', () => {
  const source = tx('Electricity', {
    date: '2026-11-24', recurring: true, details: { meter: '111', token: 'USED', units: '9' }, note: 'first', receiptUri: 'file://r.jpg',
    recurringSchedule: { frequency: 'monthly', interval: 1, startDate: '2026-11-24', postMode: 'auto' },
  });
  const [child] = deriveScheduledOccurrences([source], [], parseISODate('2026-12-24')).autoConfirmTransactions;
  assert.deepEqual([child.details, child.note, child.receiptUri], [{ meter: '111' }, undefined, undefined]);
  assert.deepEqual(forNextPayment(tx('Lunch', { category: 'Food', note: 'x' })).details, undefined);
});

test('works out unit prices, how long a top-up lasted and fuel use', () => {
  const list = [
    tx('Electricity', { date: '2026-11-20', details: { units: '100', meter: '1' } }),
    tx('Electricity', { date: '2026-12-05', details: { meter: '2' } }),
    tx('Electricity', { date: '2026-12-10', amount: 25, details: { units: '125,5', meter: '1' } }),
    tx('Fuel', { date: '2026-12-01', category: 'Transport', details: { odometer: '10000' } }),
    tx('Fuel', { date: '2026-12-09', category: 'Transport', amount: 48, details: { litres: '30', odometer: '10450' } }),
  ];
  assert.deepEqual(detailFacts(list[2], list, money), ['$0.20 a unit', 'The one before lasted 20 days']);
  assert.deepEqual(detailFacts(list[4], list, money), ['$1.60 a litre', '450 km since the last reading', 'About 15.0 km a litre']);
  assert.deepEqual(detailFacts(tx('Fuel', { category: 'Transport' }), [], money), []);
});

test('details, notes and photos never go into a shared budget', () => {
  const private_ = tx('Electricity', { details: { token: 'SECRET', meter: 'M-9' }, note: 'PRIVATE', receiptUri: 'file://r.jpg' });
  const budget: Budget = { id: 'b', category: 'Utilities', amount: 1, period: 'monthly', createdAt: '2026-12-01' };
  const shared = ownEntries({ budget, transactions: [private_], defaultLedgerId: 'l1', currencyForLedger: () => 'USD' }, '2026-12');
  assert.deepEqual(shared, [{ day: 10, amount: 20, currencyCode: 'USD', note: 'Electricity' }]);
});
