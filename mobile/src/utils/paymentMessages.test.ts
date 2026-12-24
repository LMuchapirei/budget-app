import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Transaction } from '../types';
import { findDuplicate, messageKey, parsePaymentMessage, splitPastedMessages, suggestCategory } from './paymentMessages';

const TODAY = '2026-12-24';
const read = (text: string) => {
  const p = parsePaymentMessage(text, TODAY);
  return p && [p.type, p.amount, p.currencyCode, p.description, p.date];
};

// Written to resemble common alerts. Replace or extend with real, redacted ones.
const PAYMENTS: [string, unknown[]][] = [
  ['You have sent USD 10.00 to TARIRO MOYO 0771234567. Approval Code: PP261224.1015.A1. New wallet balance: USD 34.00', ['expense', 10, 'USD', 'Tariro Moyo', undefined]],
  ['You have received USD 50.00 from TENDAI NCUBE. Approval Code: MP261224. New wallet balance: USD 84.00', ['income', 50, 'USD', 'Tendai Ncube', undefined]],
  ['Merchant Payment Confirmation: ZiG 325.50 to PICK N PAY AVONDALE. Txn cost ZiG 4.10. New balance: ZiG 1,020.00', ['expense', 325.5, 'ZWG', 'Pick N Pay Avondale', undefined]],
  ['CashOut Confirmation: USD 20.00 from JOHN BANDA 12345. New wallet balance: USD 45.10', ['expense', 20, 'USD', 'John Banda', undefined]],
  ['Confirmed. You have bought $1.00 airtime for 0771234567. Balance: $3.20', ['expense', 1, 'USD', 'Airtime', undefined]],
  ['FNB :-) R150.00 reserved for purchase @ Spar Rosebank from FNB card a/c..1234 using card..9876. Avail R500. 23Dec 10:15', ['expense', 150, 'ZAR', 'Spar Rosebank', '2026-12-23']],
  ['Capitec: Money out -R250.00; Card Purchase; CHECKERS HYPER; Bal R1 234.56', ['expense', 250, 'ZAR', 'Checkers Hyper', undefined]],
  ['R 1 299.00 purchased at UBER*TRIP 22DEC 10:15 Card xx1234 Avail R 90.00', ['expense', 1299, 'ZAR', 'Uber Trip', '2026-12-22']],
  ['A debit of USD 45.00 on your account ending 1234 at SHELL BORROWDALE on 24-12-2026. Available balance USD 300.00', ['expense', 45, 'USD', 'Shell Borrowdale', '2026-12-24']],
  ['Your account 1234 has been credited with USD 1,450.00 on 2026-12-23. Ref SALARY. Bal: USD 1,512.10', ['income', 1450, 'USD', 'Money received', '2026-12-23']],
  ['SLK4 Confirmed. Ksh500.00 sent to JANE DOE 0712345678 on 20/12/26 at 1:02 PM. New M-PESA balance is Ksh1,200.00. Transaction cost, Ksh7.00.', ['expense', 500, 'KES', 'Jane Doe', '2026-12-20']],
  ['Available balance USD 90.00 after payment of USD 12.00 to ZUVA', ['expense', 12, 'USD', 'Zuva', undefined]],
];

for (const [text, expected] of PAYMENTS) {
  test(`reads: ${text.slice(0, 50)}`, () => assert.deepEqual(read(text), expected));
}

test('ignores messages where no money moved', () => {
  for (const text of [
    'Your OTP is 483920 for a payment of USD 45.00 to AMAZON. Do not share it.',
    'Your purchase of R250.00 at CHECKERS was declined. Insufficient funds.',
    'Your available balance is USD 45.00',
    'Your ZESA bill of USD 30.00 is due on 28 Dec',
    'WIN $1000! Buy airtime and stand a chance. T&Cs apply',
    'You qualify for a loan of USD 500. Get paid today!',
    'Reversal: USD 10.00 sent to TARIRO has been returned',
    'Lunch at 12? I will bring 2 friends', 'Payment received, thank you', '',
  ]) assert.equal(read(text), null, text);
});

test('never takes a future or impossible date', () => {
  assert.equal(read('You have sent USD 1.00 to ANNA on 31-12-2026')![4], undefined);
  assert.equal(read('You have sent USD 1.00 to ANNA on 45/13/2026')![4], undefined);
  assert.equal(read('You have sent USD 1.00 to ANNA 28Dec')![4], '2025-12-28');
});

test('splits several messages, but keeps one email together', () => {
  const [a, b] = [PAYMENTS[0][0], PAYMENTS[1][0]];
  assert.deepEqual(splitPastedMessages(`${a}\n\nHi, see below\n\n${b}`, TODAY), [a, b]);
  const email = 'Thank you for your payment\n\nAmount: USD 9.99\n\nMerchant: Netflix\n\nDate: 2026-12-20';
  assert.equal(splitPastedMessages(email, TODAY).length, 1);
  assert.deepEqual(read(email), ['expense', 9.99, 'USD', 'Netflix', '2026-12-20']);
  assert.deepEqual(splitPastedMessages('hello', TODAY), []);
});

test('suggests a category, preferring what was used before', () => {
  const p = parsePaymentMessage(PAYMENTS[2][0], TODAY)!;
  assert.equal(suggestCategory(p, []), 'Food');
  const past = { type: 'expense', description: 'pick n pay avondale', category: 'Household' } as Transaction;
  assert.equal(suggestCategory(p, [past]), 'Household');
  assert.equal(suggestCategory(parsePaymentMessage(PAYMENTS[1][0], TODAY)!, []), 'Other Income');
});

test('spots payments that are already recorded', () => {
  const saved = { type: 'expense', amount: 10, date: '2026-12-23', importKey: 'k', ledgerId: 'l' } as Transaction;
  const p = { type: 'expense' as const, amount: 10, date: TODAY, importKey: 'other', ledgerId: 'l' };
  assert.equal(findDuplicate({ ...p, importKey: 'k', amount: 99 }, [saved]), 'imported');
  assert.equal(findDuplicate(p, [saved]), 'similar');
  assert.equal(findDuplicate({ ...p, ledgerId: 'm' }, [saved]), null);
  assert.equal(findDuplicate({ ...p, date: '2026-12-20' }, [saved]), null);
  assert.equal(messageKey('a  b', 1), messageKey('a b', 1));
  assert.notEqual(messageKey('a b', 1), messageKey('a b', 2));
});

test('stays fast on long or hostile text', () => {
  const start = Date.now();
  for (const text of ['R1 '.repeat(6000), 'to '.repeat(6000), `paid USD 1 to ${'x '.repeat(9000)}`]) parsePaymentMessage(text, TODAY);
  assert.ok(Date.now() - start < 500, `${Date.now() - start}ms`);
});
