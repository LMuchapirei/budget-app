import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SharedBudget, Transaction } from '../../types';
import { decodeFile } from '../sharedBudgets/codec';
import { BackupError, parseBackup } from './format';

const tx = (over: object = {}): Transaction =>
  ({ id: 't1', type: 'expense', amount: 5, description: '', category: 'Food', date: '2026-12-01', recurring: false, ledgerId: 'l1', ...over }) as Transaction;
const shared: SharedBudget = {
  id: 'S'.repeat(16), budgetId: 'b1', ownerId: 'A'.repeat(16), revision: 3, name: 'Food', cap: 500, currencyCode: 'USD',
  removedMembers: [], members: [{ id: 'A'.repeat(16), name: 'Ana', revision: 9, months: {} }], shareNotes: false,
};
const data = (over: object = {}) => ({
  transactions: [tx()], ledgers: [{ id: 'l1', name: 'Cash', description: '', color: '#000', currencyCode: 'USD', currencySymbol: '$', isDefault: true }],
  activeLedger: 'l1', budgets: [{ id: 'b1', category: 'Food', amount: 500, period: 'monthly', createdAt: '2026-12-01' }],
  sharedBudgets: [shared], shareProfile: { id: 'A'.repeat(16), name: 'Ana' }, ...over,
});
const file = (over: object = {}, root: object = {}) =>
  JSON.stringify({ schemaVersion: 1, exportedAt: '2026-12-24T10:00:00.000Z', app: { name: 'the-budget' }, data: data(over), ...root });

test('reads a good backup, including one from before newer sections existed', () => {
  const { data: d, skipped, exportedAt } = parseBackup(file());
  assert.deepEqual(d.transactions, [tx()]);
  assert.deepEqual(d.sharedBudgets, [shared]);
  assert.deepEqual([skipped, exportedAt, d.goals.length], [0, '2026-12-24T10:00:00.000Z', 0]);
  const old = parseBackup(file({ sharedBudgets: undefined, shareProfile: undefined }));
  assert.deepEqual([old.data.sharedBudgets, old.data.shareProfile, old.skipped], [[], null, 0]);
});

test('refuses files that are not a usable backup, with a clear reason', () => {
  for (const text of ['', 'hi', 'null', '[]', '{}', '{"app":{"name":"other"},"data":{}}']) {
    assert.throws(() => parseBackup(text), (e) => e instanceof BackupError && /not a backup/.test(e.message));
  }
  assert.throws(() => parseBackup(file({}, { schemaVersion: 2 })), /newer version/);
  assert.throws(() => parseBackup(file({ transactions: 'x' })), /damaged/);
  assert.throws(() => parseBackup(file({ budgets: {} })), /damaged/);
  assert.throws(() => parseBackup(file({ transactions: [{ id: 1 }] })), /damaged/);
  assert.throws(() => parseBackup('{"type":"the-budget-shared-update"}'), /shared budget file/);
  assert.throws(() => decodeFile(file()), /full backup/);
});

test('leaves out damaged and repeated records, and counts them', () => {
  const bad = [
    tx({ id: 'a', amount: 'abc' }), tx({ id: 'b', date: '01/12/2026' }), tx({ id: 'c', type: 'gift' }), tx({ id: '' }),
    tx({ id: 'd', recurring: true, recurringSchedule: { frequency: 'hourly', interval: 1, startDate: '2026-12-01' } }), tx(), null,
  ];
  const result = parseBackup(file({ transactions: [tx(), ...bad] }));
  assert.equal(result.data.transactions.length, 1);
  assert.equal(result.skipped, bad.length);
});

test('entries whose account is missing move to the default account', () => {
  const { data: d } = parseBackup(file({ transactions: [tx({ ledgerId: 'gone' }), tx({ id: 't2', ledgerId: undefined })] }));
  assert.deepEqual(d.transactions.map((t) => t.ledgerId), ['l1', 'l1']);
});

test('exactly one default account comes back', () => {
  const l = data().ledgers[0];
  const both = parseBackup(file({ ledgers: [l, { ...l, id: 'l2' }] })).data.ledgers;
  assert.deepEqual(both.map((x) => x.isDefault), [true, false]);
  const none = parseBackup(file({ ledgers: [{ ...l, isDefault: false }] })).data.ledgers;
  assert.deepEqual(none.map((x) => x.isDefault), [true]);
});

test('drops reminders from the old phone and unsafe photos and shared budgets', () => {
  const record = { id: 'r', sourceTransactionId: 't1', originalDueDate: '2026-12-01', effectiveDueDate: '2026-12-01', status: 'pending', notificationId: 'n', notificationScheduledAt: 'x' };
  const { data: d, photos } = parseBackup(
    file({ scheduledOccurrenceRecords: [record], sharedBudgets: [{ ...shared, cap: -1 }] }, {
      photos: { ok: { extension: 'jpg', base64: 'AA==' }, bad: { extension: '../../x', base64: 'AA==' }, worse: 4 },
    }),
  );
  assert.ok(!('notificationId' in d.scheduledOccurrenceRecords[0]));
  assert.deepEqual(Object.keys(photos), ['ok']);
  assert.equal(d.sharedBudgets.length, 0);
});

test('keeps the chosen navigation style, defaulting to the bottom bar', () => {
  const nav = (theme: object) =>
    parseBackup(file({ themePreferences: { preset: 'warm-cream', mode: 'system', accent: null, ...theme } })).data.themePreferences?.navStyle;
  assert.deepEqual([nav({ navStyle: 'top' }), nav({}), nav({ navStyle: 'sideways' })], ['top', 'bottom', 'bottom']);
});

test('keeps the chosen look, defaulting to modern', () => {
  const look = (theme: object) =>
    parseBackup(file({ themePreferences: { preset: 'warm-cream', mode: 'system', accent: null, ...theme } })).data.themePreferences?.look;
  assert.deepEqual([look({ look: 'classic' }), look({}), look({ look: 'x' })], ['classic', 'modern', 'modern']);
});

test('keeps entry details, and drops an entry whose details are damaged', () => {
  const good = tx({ details: { meter: '1' }, note: 'n', receiptUri: 'file://x.jpg' });
  const { data: d, skipped } = parseBackup(file({ transactions: [good, tx({ id: 't2', details: { meter: { a: 1 } } })] }));
  assert.deepEqual([d.transactions, skipped], [[good], 1]);
});

test('backups made before the app was renamed still open', () => {
  assert.equal(parseBackup(file({}, { app: { name: 'the-budget', platform: 'mobile' } })).data.transactions.length, 1);
});
