import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateSync, strToU8 } from 'fflate';
import type { Budget, SharedBudget, Transaction } from '../../types';
import { FrameCollector, ShareCodeError, decodeFile, encodeFile, encodeFrames, fromBase64Url, toBase64Url } from './codec';
import { LIMITS, allowMember, hasNews, merge, ownEntries, publish, removeMember, shiftMonth } from './model';

const NOW = new Date(2026, 11, 24, 12);
const later = (seconds: number) => new Date(NOW.getTime() + seconds * 1000);
const A = { id: 'A'.repeat(16), name: 'Ana' };
const B = { id: 'B'.repeat(16), name: 'Ben' };
const C = { id: 'C'.repeat(16), name: 'Chipo' };

const budget: Budget = {
  id: 'local-1', category: 'Food', amount: 500, period: 'monthly', createdAt: NOW.toISOString(),
};
const tx = (over: Partial<Transaction> = {}): Transaction => ({
  id: Math.random().toString(), type: 'expense', amount: 10, description: 'Bread',
  category: 'Food', date: '2026-12-05', recurring: false, ...over,
});
const source = (transactions: Transaction[], b = budget) => ({
  budget: b, transactions, defaultLedgerId: 'default-ledger',
  currencyForLedger: (id: string) => (id === 'rand' ? 'ZAR' : 'USD'),
});
const fresh = (over: Partial<SharedBudget> = {}): SharedBudget => ({
  id: 'S'.repeat(16), budgetId: 'local-1', ownerId: A.id, revision: 1, name: 'Food', cap: 500,
  currencyCode: 'USD', removedMembers: [], members: [], shareNotes: false, ...over,
});
const scan = (frames: string[]) => {
  const collector = new FrameCollector();
  for (const frame of frames) {
    const step = collector.add(frame);
    if (step.kind === 'done') return step.shared;
  }
  throw new Error('incomplete');
};
const send = (shared: SharedBudget) => scan(encodeFrames(shared));
const spent = (shared: SharedBudget, who: { id: string }, month = '2026-12') =>
  (shared.members.find((m) => m.id === who.id)?.months[month] ?? []).reduce((s, e) => s + e.amount, 0);

test('counts only matching expenses', () => {
  const list = [
    tx(), tx({ type: 'income' }), tx({ transferPairId: 'x' }), tx({ category: 'Health' }),
    tx({ date: '2026-11-30' }), tx({ ledgerId: 'rand', amount: 7 }),
  ];
  assert.deepEqual(ownEntries(source(list), '2026-12').map((e) => [e.amount, e.currencyCode]), [[10, 'USD'], [7, 'ZAR']]);
  assert.equal(ownEntries(source(list, { ...budget, ledgerId: 'rand' }), '2026-12').length, 1);
});

test('months roll over a year end', () => {
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
});

test('a code round-trips, and never contains descriptions unless asked', () => {
  const list = [tx({ description: 'Secret 🍞 café' }), tx({ amount: 19.99, date: '2026-11-02' })];
  const quiet = publish(fresh(), A, source(list), NOW);
  const { budgetId, shareNotes, ...core } = quiet;
  assert.deepEqual(send(quiet), core);
  assert.ok(!JSON.stringify(quiet).includes('Secret'));
  const open = publish(fresh({ shareNotes: true }), A, source(list), NOW);
  assert.equal(send(open).members[0].months['2026-12'][0].note, 'Secret 🍞 café');
});

test('two-way sync, repeats, stale codes, edits and deletions', () => {
  let a = publish(fresh(), A, source([tx({ amount: 100 })]), NOW);
  let b = publish(fresh(send(a)), B, source([tx({ amount: 40 }), tx({ amount: 5 })]), NOW);
  const stale = send(b);
  a = merge(a, stale, A.id, NOW).shared;
  assert.equal(spent(a, B), 45);
  assert.deepEqual(merge(a, stale, A.id, NOW), { shared: a, updated: [], selfRemoved: false });

  b = publish(b, B, source([tx({ amount: 60 })]), later(5));
  const result = merge(a, send(b), A.id, NOW);
  assert.deepEqual(result.updated, ['Ben']);
  assert.equal(spent(result.shared, B), 60);
  assert.equal(spent(merge(result.shared, stale, A.id, NOW).shared, B), 60);
});

test('revision rises within a second and when the clock goes backwards', () => {
  const one = publish(fresh(), A, source([]), NOW);
  const two = publish(one, A, source([]), later(-9999));
  assert.ok(two.members[0].revision > one.members[0].revision);
});

test('figures reach people through someone else, in any order', () => {
  const a = publish(fresh(), A, source([tx({ amount: 1 })]), NOW);
  const b = publish(fresh(send(a)), B, source([tx({ amount: 2 })]), NOW);
  const c = publish(fresh(send(b)), C, source([tx({ amount: 4 })]), NOW);
  const x = merge(a, send(c), A.id, NOW).shared;
  const y = merge(merge(a, send(b), A.id, NOW).shared, send(c), A.id, NOW).shared;
  assert.deepEqual([spent(x, A), spent(x, B), spent(x, C)], [1, 2, 4]);
  assert.deepEqual(x, y);
});

test('only the owner changes the cap', () => {
  let a = publish(fresh(), A, source([]), NOW);
  let b = publish(fresh(send(a)), B, source([], { ...budget, category: 'Groceries', amount: 9 }), NOW);
  assert.equal(b.cap, 500);
  a = publish(a, A, source([], { ...budget, amount: 650 }), later(5));
  b = merge(b, send(a), B.id, NOW).shared;
  assert.equal(b.cap, 650);
  const forged = { ...b, cap: 1, revision: b.revision + 99 };
  assert.equal(merge(a, forged, A.id, NOW).shared.cap, 650);
  assert.equal(merge(b, { ...forged, ownerId: C.id }, B.id, NOW).shared.ownerId, A.id);
  assert.equal(merge(b, { ...forged, ownerId: C.id }, B.id, NOW).shared.cap, 650);
});

test('nobody else can overwrite my own figures', () => {
  const a = publish(fresh(), A, source([tx()]), NOW);
  const forged = { ...a, members: [{ ...a.members[0], months: {}, revision: a.members[0].revision + 99 }] };
  assert.equal(spent(merge(a, forged, A.id, NOW).shared, A), 10);
});

test('a removed member stays gone when relayed, and can be allowed back', () => {
  let a = publish(fresh(), A, source([]), NOW);
  const b = publish(fresh(send(a)), B, source([tx()]), NOW);
  const c = publish(fresh(send(b)), C, source([]), NOW);
  a = removeMember(merge(a, send(c), A.id, NOW).shared, B.id, later(5));
  assert.equal(a.members.some((m) => m.id === B.id), false);
  assert.equal(merge(a, send(c), A.id, NOW).shared.members.some((m) => m.id === B.id), false);
  assert.equal(merge(c, send(a), C.id, NOW).shared.members.some((m) => m.id === B.id), false);
  assert.equal(merge(b, send(a), B.id, NOW).selfRemoved, true);
  a = allowMember(a, B.id, later(6));
  assert.equal(merge(a, send(b), A.id, NOW).shared.members.some((m) => m.id === B.id), true);
  assert.equal(removeMember(a, A.id, NOW), a);
});

test('old months are dropped on merge', () => {
  const a = publish(fresh(), A, source([]), NOW);
  const b = publish(fresh(send(a)), B, source([tx(), tx({ date: '2026-11-01' })]), NOW);
  const merged = merge(a, send(b), A.id, new Date(2027, 0, 2)).shared;
  assert.deepEqual(Object.keys(merged.members.find((m) => m.id === B.id)!.months), ['2026-12']);
});

test('busy months become daily totals with the same sum', () => {
  const many = Array.from({ length: LIMITS.publishedEntries + 50 }, (_, i) =>
    tx({ amount: 1.1, date: `2026-12-${String((i % 28) + 1).padStart(2, '0')}` }));
  const a = publish(fresh({ shareNotes: true }), A, source(many), NOW);
  assert.equal(a.members[0].months['2026-12'].length, 28);
  assert.equal(Math.round(spent(a, A) * 100), many.length * 110);
});

const big = () => {
  // Awkward amounts so the payload needs several codes.
  const list = Array.from({ length: 150 }, (_, i) =>
    tx({ amount: ((i * 7919) % 90000) / 100 + 1, date: `2026-12-${String((i * 13 % 28) + 1).padStart(2, '0')}`, description: `Shop ${(i * 7919) % 9973}` }));
  return publish(fresh({ shareNotes: true }), A, source(list), NOW);
};

test('several codes work out of order, repeated, and from a mix of phones', () => {
  const frames = encodeFrames(big());
  assert.ok(frames.length > 2);
  assert.equal(scan([...frames].reverse()).members[0].months['2026-12'].length, 150);
  const other = encodeFrames(publish(fresh(), B, source([tx()]), NOW));
  const collector = new FrameCollector();
  assert.deepEqual(collector.add(frames[0]), { kind: 'progress', have: 1, total: frames.length });
  assert.deepEqual(collector.add(frames[0]), { kind: 'progress', have: 1, total: frames.length });
  assert.equal(collector.add(other[0]).kind, 'done');
  assert.deepEqual(collector.add(frames[1]), { kind: 'progress', have: 1, total: frames.length });
});

test('bad codes are ignored or rejected with a readable error', () => {
  const collector = new FrameCollector();
  for (const junk of ['', 'https://example.com', 'BGT1:zz:1:1:abc', 'BGT1:00000000:2:1:abc']) {
    assert.equal(collector.add(junk).kind, 'ignored');
  }
  const [frame] = encodeFrames(publish(fresh(), A, source([]), NOW));
  const last = frame.endsWith('A') ? 'B' : 'A';
  assert.throws(() => collector.add(frame.slice(0, -1) + last), ShareCodeError);
  assert.throws(() => collector.add(frame.replace('BGT1', 'BGT2')), /different version/);
  assert.equal(collector.add(frame).kind, 'done');
});

test('well-formed codes with hostile content are rejected', () => {
  const good = publish(fresh(), A, source([tx()]), NOW);
  const me = good.members[0];
  const withEntry = (entry: object) => ({
    ...good, members: [{ ...me, months: { '2026-12': [{ ...me.months['2026-12'][0], ...entry }] } }],
  });
  const bad: SharedBudget[] = [
    { ...good, id: '../../etc' }, { ...good, cap: 0 }, { ...good, cap: -5 }, { ...good, currencyCode: 'XXX' },
    { ...good, name: ' ' }, { ...good, members: [me, me] },
    { ...good, members: Array.from({ length: 13 }, () => me) },
    { ...good, members: [{ ...me, revision: 1.5 }] },
    { ...good, members: [{ ...me, months: JSON.parse('{"__proto__":[]}') }] },
    withEntry({ amount: -10 }), withEntry({ amount: 1e12 }), withEntry({ day: 40 }),
  ];
  for (const item of bad) assert.throws(() => send(item), ShareCodeError);
});

test('an update file carries the same data, and other files are refused', () => {
  const shared = big();
  assert.deepEqual(decodeFile(encodeFile(shared)), send(shared));
  const file = JSON.parse(encodeFile(shared));
  const other = [
    '', 'hello', 'null', '[]', '"x"', '{"schemaVersion":1,"data":{}}',
    JSON.stringify({ ...file, data: 5 }),
  ];
  for (const content of other) assert.throws(() => decodeFile(content), /not a shared budget update/);
  assert.throws(() => decodeFile(JSON.stringify({ ...file, data: `${file.data}A` })), /damaged/);
  assert.throws(() => decodeFile(JSON.stringify({ ...file, version: 2 })), /different version/);
});

test('hasNews agrees with what a merge would change', () => {
  const a = publish(fresh(), A, source([]), NOW);
  const b = publish(fresh(send(a)), B, source([tx()]), NOW);
  assert.equal(hasNews(a, send(b), A.id), true);
  assert.equal(hasNews(merge(a, send(b), A.id, NOW).shared, send(b), A.id), false);
  assert.equal(hasNews(b, send(a), B.id), false);
  const raised = publish(a, A, source([], { ...budget, amount: 650 }), later(5));
  assert.equal(hasNews(b, send(raised), B.id), true);
  assert.equal(hasNews(removeMember(merge(a, send(b), A.id, NOW).shared, B.id, NOW), send(b), A.id), false);
});

test('a decompression bomb is refused quickly', () => {
  const body = toBase64Url(deflateSync(strToU8('0'.repeat(20_000_000)), { level: 9 }));
  const chunks = body.match(/.{1,440}/g)!;
  const crc = (text: string) => {
    let c = ~0;
    for (const ch of text) { c ^= ch.charCodeAt(0); for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0); }
    return (~c >>> 0).toString(16).padStart(8, '0');
  };
  const frames = chunks.map((chunk, i) => `BGT1:${crc(body)}:${i + 1}:${chunks.length}:${chunk}`);
  const start = Date.now();
  assert.throws(() => scan(frames), ShareCodeError);
  assert.ok(Date.now() - start < 1500);
});

test('base64url handles every length', () => {
  for (let n = 0; n < 20; n++) {
    const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 97 + 200) & 255);
    assert.deepEqual(fromBase64Url(toBase64Url(bytes)), bytes);
  }
});
