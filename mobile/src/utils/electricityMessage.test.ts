import assert from 'node:assert/strict';
import { test } from 'node:test';
import { electricityDetails, parseElectricityMessage } from './electricityMessage';
import { analyzePaymentEvidenceText } from './paymentEvidence';
import { parsePaymentMessage, walletCopies } from './paymentMessages';

// A real layout with made-up numbers.
const SMS = `Token: 1111 2222 3333 4444 5555
Meter: 12345678901
KwH: 108.18
Energy: ZWG273.58
Debt: ZWG0.00
REA: ZWG16.42
VAT: ZWG0.00
Total Amt: ZWG290.00
Tendered: ZWG300.00
02/12/26 15:48`;
const context = { expectedAmount: 62, expectedMerchant: 'Electricity', expectedDate: '2026-12-05', currencyCode: 'USD' };

test('reads the token, meter, units and the full amount', () => {
  const found = parseElectricityMessage(SMS)!;
  assert.deepEqual(found, { token: '1111 2222 3333 4444 5555', meter: '12345678901', units: '108.18', total: 290, currencyCode: 'ZWG' });
  assert.deepEqual(electricityDetails(found), { units: '108.18', token: '1111 2222 3333 4444 5555', meter: '12345678901' });
});

test('copes with other ways of writing it', () => {
  const other = parseElectricityMessage('ZESA token 11112222333344445555 for meter no. 07123456789. 45.5 kWh. Amount paid USD 10');
  assert.deepEqual(other, { token: '1111 2222 3333 4444 5555', meter: '07123456789', units: '45.5', total: 10, currencyCode: 'USD' });
});

test('does not mistake other messages for electricity', () => {
  for (const text of ['You have sent USD 10.00 to TARIRO 0771234567', 'Meter: 12345678901 KwH: 10', 'Card 1111 2222 3333 4444 5555', 'Card 1111 2222 3333 4444 meter', '']) {
    assert.equal(parseElectricityMessage(text), null, text);
  }
});

test('payment proof shows the total paid, not the energy part', () => {
  const found = analyzePaymentEvidenceText(SMS, context);
  assert.deepEqual([found.amount, found.currencyCode, found.paidAt, found.merchant], [290, 'ZWG', '2026-12-02', 'Electricity']);
  const shown = Object.fromEntries(found.insights!.map((i) => [i.type, i.value]));
  assert.deepEqual(shown, {
    paid_amount: 'ZWG 290', units: '108.18 kWh', token: '1111 2222 3333 4444 5555', meter: '12345678901',
    merchant: 'Electricity', paid_date: '2 Dec 2026', match_quality: 'Likely match',
  });
});

test('totals win over tax and parts in any itemised message', () => {
  const read = (text: string) => analyzePaymentEvidenceText(text, { currencyCode: 'USD' }).amount;
  assert.equal(read('Subtotal: USD 40.00\nVAT: USD 6.00\nTotal: USD 46.00'), 46);
  assert.equal(read('You paid USD 12.00 to ZUVA. Balance USD 90.00'), 12);
});

test('an electricity message can be imported as an entry with its details', () => {
  assert.deepEqual(parsePaymentMessage(SMS, '2026-12-24'), {
    type: 'expense', amount: 290, currencyCode: 'ZWG', description: 'Electricity', date: '2026-12-02',
    details: { units: '108.18', token: '1111 2222 3333 4444 5555', meter: '12345678901' },
  });
});

test('the wallet message for the same top-up is spotted, once', () => {
  const pay = (amount: number, date: string, currencyCode = 'ZWG', details?: Record<string, string>) => ({ type: 'expense' as const, amount, date, currencyCode, details });
  const token = pay(290, '2026-12-02', 'ZWG', { token: 'x' });
  const wallet = pay(290, '2026-12-02');
  const others = [pay(290, '2026-12-02'), pay(290, '2026-12-09'), pay(290, '2026-12-02', 'USD'), pay(29, '2026-12-02')];
  assert.deepEqual([...walletCopies([wallet, token, ...others])], [wallet]);
  assert.equal(walletCopies(others).size, 0);
});
