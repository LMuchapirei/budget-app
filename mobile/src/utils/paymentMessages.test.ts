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

// Emails, written to resemble common receipts. Extend with real, redacted ones.
const EMAILS: [string, string, unknown[] | null][] = [
  ['shop receipt with items, tax and a footer', `Thank you for shopping at Greenleaf Market!

Order confirmation #100234
December 23, 2026

Bread            $1.50
Coffee beans     $12.00
Subtotal: $13.50
VAT: $2.03
Delivery: $3.00
Grand Total: $18.53

If you did not place this order, you can request that it be cancelled within 24 hours.
Win a hamper! Spend $50 this month. Your next bill is due on 30 December.`, ['expense', 18.53, 'USD', 'Greenleaf Market', '2026-12-23']],
  ['bank debit notice', `Dear Customer,

Your account ending 1234 has been debited.

Transaction amount: USD 45.00
Merchant: SHELL BORROWDALE
Date: 22/12/2026
Available balance: USD 300.00

We will never ask for your PIN.`, ['expense', 45, 'USD', 'Shell Borrowdale', '2026-12-22']],
  ['money received', `Hello Ana,

You've received a payment.

Amount received: $250.00
Paid by: Tendai Ncube
Date: 2026-12-20

View it in your account.`, ['income', 250, 'USD', 'Tendai Ncube', '2026-12-20']],
  ['a landlord confirming our payment', `Good day

We have received your payment of USD 420.00 for December.

Payment to: Hillside Properties
Regards
Accounts`, ['expense', 420, 'USD', 'Hillside Properties', undefined]],
  ['subscription receipt', `Your receipt from Netflix

Date paid
December 6, 2026

Amount paid
$9.99

Payment method Visa 4242
Your next payment of $9.99 will be charged on January 6, 2027.`, ['expense', 9.99, 'USD', 'Netflix', '2026-12-06']],
  ['refund', `Your refund is on its way

We have refunded your purchase.

Total: ZAR 1,299.00
Store: Takealot

It can take 5 days.`, ['income', 1299, 'ZAR', 'Takealot', undefined]],
  ['unpaid bill', `Your statement is ready

Account: 8812

Amount due: USD 60.00
Please pay USD 60.00 by 30 December.

Thank you for being a customer.`, null],
  ['failed payment', `Hi Ana,

Your payment was declined.

Amount: $14.99
Merchant: Spotify

Please update your card.`, null],
  ['advert', `Festive sale!

Save $50 on your next purchase.
Laptops from only $299
Phones up to $100 off

Shop now
Unsubscribe`, null],
  ['newsletter with no money', `Hello

This month we moved office.
Come and visit.

Regards
The team`, null],
];
for (const [name, text, expected] of EMAILS) test(`email: ${name}`, () => assert.deepEqual(read(text), expected));

test('an email stating one payment twice is one payment', () => {
  const text = 'You have paid USD 30.00 to ZESA.\n\nDetails\n\nAmount paid: USD 30.00 to ZESA\n\nThank you';
  assert.equal(splitPastedMessages(text, TODAY).length, 1);
});
test('long hostile emails stay fast', () => {
  const start = Date.now();
  for (const text of ['Total: $1\n'.repeat(9000), 'payment to A\n'.repeat(7000), `receipt from ${'A '.repeat(45000)}`, 'a'.repeat(99000)]) splitPastedMessages(text, TODAY);
  assert.ok(Date.now() - start < 1500, `${Date.now() - start}ms`);
});
