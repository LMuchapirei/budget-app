import type { Transaction } from '../types';
import { parseISODate } from './recurring';
import { parseAmount } from './quickItems';

export type DetailKind = 'electricity' | 'medical' | 'fuel' | 'school' | 'account';

export interface DetailField {
  key: string;
  label: string;
  numeric?: boolean;
  /** Stays the same from one payment to the next, so it is filled in for you. */
  lasting?: boolean;
}

export const DETAIL_FIELDS: Record<DetailKind, DetailField[]> = {
  electricity: [
    { key: 'units', label: 'Units (kWh)', numeric: true },
    { key: 'token', label: 'Token' },
    { key: 'meter', label: 'Meter number', lasting: true },
  ],
  medical: [
    { key: 'provider', label: 'Provider', lasting: true },
    { key: 'member', label: 'Member number', lasting: true },
    { key: 'covered', label: 'Who is covered', lasting: true },
  ],
  fuel: [
    { key: 'litres', label: 'Litres', numeric: true },
    { key: 'odometer', label: 'Odometer (km)', numeric: true },
  ],
  school: [
    { key: 'student', label: 'Child', lasting: true },
    { key: 'term', label: 'Term' },
    { key: 'receipt', label: 'Receipt number' },
  ],
  account: [{ key: 'reference', label: 'Account or reference number', lasting: true }],
};

type Described = Pick<Transaction, 'type' | 'description' | 'category'> & { transferPairId?: string };

/** Which details suit an entry, judging by its name and category. */
export function detailKind(entry: Described): DetailKind | null {
  if (entry.type !== 'expense' || entry.transferPairId) return null;
  const name = entry.description;
  const either = `${name} ${entry.category}`;
  if (/electric|\b(zesa|eskom)\b/i.test(either) || (/\bpower\b/i.test(name) && entry.category === 'Utilities')) {
    return 'electricity';
  }
  if (/\b(medical|health|funeral) (cover|aid|insurance)\b/i.test(either)) return 'medical';
  if (/\b(fuel|petrol|diesel)\b/i.test(either)) return 'fuel';
  if (/\b(school|term|tuition|college|cr[eè]che) ?fees?\b|\btuition\b/i.test(either)) return 'school';
  if (
    entry.category === 'Utilities' ||
    entry.category === 'Housing' ||
    /\b(water|internet|wifi|fibre|rent|rates|levy|insurance|licence|license)\b/i.test(name)
  ) {
    return 'account';
  }
  return null;
}

const nameOf = (entry: Described) => entry.description.trim().toLowerCase();
const newestFirst = (a: Transaction, b: Transaction) => b.date.localeCompare(a.date);

/** Numbers that do not change, taken from the last time this was paid. */
export function lastingDetails(entry: Described, history: Transaction[]): Record<string, string> {
  const kind = detailKind(entry);
  if (!kind) return {};
  const alike = history
    .filter((t) => t.details && detailKind(t) === kind)
    // A reference belongs to one bill only: the water account is not the internet one.
    .filter((t) => kind !== 'account' || nameOf(t) === nameOf(entry))
    .sort(newestFirst);
  const ordered = [...alike.filter((t) => nameOf(t) === nameOf(entry)), ...alike];
  const found: Record<string, string> = {};
  for (const { key, lasting } of DETAIL_FIELDS[kind]) {
    const value = lasting ? ordered.find((t) => t.details?.[key])?.details?.[key] : undefined;
    if (value) found[key] = value;
  }
  return found;
}

/** Keeps what belongs to this kind of entry and is not blank. */
export function cleanDetails(entry: Described, details: Record<string, string>): Record<string, string> | undefined {
  const kind = detailKind(entry);
  if (!kind) return undefined;
  const kept = DETAIL_FIELDS[kind]
    .map(({ key }) => [key, (details[key] ?? '').trim()] as const)
    .filter(([, value]) => value !== '');
  return kept.length > 0 ? Object.fromEntries(kept) : undefined;
}

/**
 * What the next payment of a schedule takes from the saved one: the meter
 * number, but not a token that has been used or a photo of another receipt.
 */
export function forNextPayment(source: Transaction): Pick<Transaction, 'details' | 'note' | 'receiptUri'> {
  const kind = detailKind(source);
  const lasting = kind
    ? DETAIL_FIELDS[kind].filter((f) => f.lasting && source.details?.[f.key]).map((f) => [f.key, source.details![f.key]])
    : [];
  return {
    details: lasting.length > 0 ? Object.fromEntries(lasting) : undefined,
    note: undefined,
    receiptUri: undefined,
  };
}

/** Label and value of each detail an entry has. */
export function listDetails(entry: Transaction): { key: string; label: string; value: string }[] {
  const kind = detailKind(entry);
  if (!kind || !entry.details) return [];
  return DETAIL_FIELDS[kind]
    .filter(({ key }) => entry.details?.[key])
    .map(({ key, label }) => ({ key, label, value: entry.details![key] }));
}

/** What the numbers add up to, in plain sentences. */
export function detailFacts(
  entry: Transaction,
  history: Transaction[],
  formatMoney: (n: number) => string,
): string[] {
  const kind = detailKind(entry);
  if (kind !== 'electricity' && kind !== 'fuel') return [];
  const number = (t: Transaction, key: string) => parseAmount(t.details?.[key] ?? '');
  const meter = entry.details?.meter;
  const before = history
    .filter((t) => t.id !== entry.id && t.date < entry.date && detailKind(t) === kind)
    // Two meters in the family are two separate stories.
    .filter((t) => !meter || !t.details?.meter || t.details.meter === meter)
    .sort(newestFirst);
  const facts: string[] = [];

  const amountOf = kind === 'electricity' ? number(entry, 'units') : number(entry, 'litres');
  if (amountOf) facts.push(`${formatMoney(entry.amount / amountOf)} a ${kind === 'electricity' ? 'unit' : 'litre'}`);

  if (kind === 'electricity' && before[0]) {
    const days = Math.round((parseISODate(entry.date).getTime() - parseISODate(before[0].date).getTime()) / 86400000);
    facts.push(`The one before lasted ${days} ${days === 1 ? 'day' : 'days'}`);
  }
  if (kind === 'fuel') {
    const now = number(entry, 'odometer');
    const last = before.map((t) => number(t, 'odometer')).find((value) => value !== null);
    if (now && last && now > last) {
      const km = Math.round(now - last);
      facts.push(`${km.toLocaleString('en-US')} km since the last reading`);
      // Only fair when every fill in between was written down, so compare neighbours.
      if (amountOf && number(before[0], 'odometer') === last) facts.push(`About ${(km / amountOf).toFixed(1)} km a litre`);
    }
  }
  return facts;
}
