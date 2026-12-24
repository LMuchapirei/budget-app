import type { Transaction, TxType } from '../types';
import { parseISODate } from './recurring';

export interface QuickItem {
  name: string;
  category: string;
  /** Account it was last saved to. Missing for suggestions never used. */
  ledgerId?: string;
}

const STARTERS: Record<TxType, [name: string, category: string][]> = {
  expense: [
    ['Groceries', 'Food'],
    ['Taxi', 'Transport'],
    ['Electricity', 'Utilities'],
    ['Airtime and data', 'Utilities'],
    ['Lunch', 'Food'],
    ['Fuel', 'Transport'],
    ['Medicine', 'Health'],
    ['Medical cover', 'Health'],
    ['Water', 'Utilities'],
    ['Rent', 'Housing'],
    ['Clothes', 'Shopping'],
    ['School fees', 'Other'],
  ],
  income: [
    ['Salary', 'Salary'],
    ['Freelance work', 'Freelance'],
    ['Gift', 'Gifts'],
    ['Something sold', 'Other Income'],
    ['Refund', 'Other Income'],
  ],
};

const key = (name: string) => name.trim().toLowerCase();

/** Entries someone chose to add, as opposed to transfers and scheduled bills. */
const typedIn = (t: Transaction, type: TxType) =>
  t.type === type && !t.transferPairId && !t.recurring && !t.generatedFromRecurringId && t.description.trim() !== '';

const newestFirst = (a: Transaction, b: Transaction) => b.date.localeCompare(a.date);

/** One-tap items: the ones used most, lately counting for more, then common ones. */
export function quickItems(transactions: Transaction[], type: TxType, today: string, limit = 12): QuickItem[] {
  const starters = new Map(STARTERS[type].map(([name, category]) => [key(name), { name, category }]));
  const now = parseISODate(today).getTime();
  const used = new Map<string, { item: QuickItem; uses: number; score: number }>();

  for (const t of transactions.filter((tx) => typedIn(tx, type)).sort(newestFirst)) {
    const id = key(t.description);
    const entry = used.get(id) ?? {
      item: { name: t.description.trim(), category: t.category, ledgerId: t.ledgerId },
      uses: 0,
      score: 0,
    };
    const monthsAgo = Math.max(0, now - parseISODate(t.date).getTime()) / (30 * 86400000);
    entry.uses += 1;
    entry.score += 0.5 ** monthsAgo;
    used.set(id, entry);
  }

  const own = Array.from(used.entries())
    // Something bought once is not a habit yet, and would crowd out the common ones.
    .filter(([id, entry]) => entry.uses > 1 || starters.has(id))
    .sort(([, a], [, b]) => b.score - a.score)
    .map(([id, entry]) => {
      starters.delete(id);
      return entry.item;
    });
  return [...own, ...starters.values()].slice(0, limit);
}

/** The last few different entries, for adding the same thing again. */
export function recentEntries(transactions: Transaction[], type: TxType, limit = 3): Transaction[] {
  const seen = new Set<string>();
  return transactions
    .filter((t) => typedIn(t, type))
    .sort(newestFirst)
    .filter((t) => {
      const id = `${key(t.description)}|${t.amount}|${t.ledgerId}`;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    })
    .slice(0, limit);
}

const STEPS = [0.5, 1, 2, 3, 5, 10, 15, 20, 30, 50, 100, 200, 500];
/** Roughly how many units buy what one dollar does, in round numbers. */
const SCALE: Record<string, number> = { ZAR: 10, ZWG: 20, ZWL: 1000, JPY: 100 };

/** Round amounts to pick from, plus the ones this person keeps using, smallest first. */
export function quickAmounts(
  transactions: Transaction[],
  type: TxType,
  currencyCode: string,
  currencyOf: (ledgerId?: string) => string | undefined,
): { amounts: number[]; usual: number } {
  const scale = (SCALE[currencyCode] ?? 1) * (type === 'income' ? 10 : 1);
  const counts = new Map<number, number>();
  for (const t of transactions) {
    if (!typedIn(t, type) || currencyOf(t.ledgerId) !== currencyCode) continue;
    counts.set(t.amount, (counts.get(t.amount) ?? 0) + 1);
  }
  const own = Array.from(counts.entries())
    // Twice can be a coincidence.
    .filter(([, uses]) => uses > 2)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 5)
    .map(([amount]) => amount);
  const amounts = Array.from(new Set([...STEPS.map((step) => step * scale), ...own])).sort((a, b) => a - b);
  return { amounts, usual: own[0] ?? 5 * scale };
}

/** "5", but "0.50". */
export const plainAmount = (amount: number) => (Number.isInteger(amount) ? String(amount) : amount.toFixed(2));

/** Reads "12.50", "12,50" and "1,250.00". Returns null when it is not an amount above zero. */
export function parseAmount(text: string): number | null {
  const clean = text.replace(/\s/g, '');
  const commaIsDecimal = /^\d*,\d{1,2}$/.test(clean);
  const plain = commaIsDecimal ? clean.replace(',', '.') : clean.replace(/,(?=\d{3}(\D|$))/g, '');
  if (!/^(\d+\.?\d*|\.\d+)$/.test(plain)) return null;
  const value = Number(plain);
  return value > 0 ? value : null;
}

export const PAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'] as const;
export type PadKey = (typeof PAD_KEYS)[number];

/** The amount after a key on the number pad. Keys that make no sense do nothing. */
export function pressKey(amount: string, padKey: PadKey): string {
  if (padKey === 'back') return amount.slice(0, -1);
  if (padKey === '.') return amount.includes('.') ? amount : `${amount || '0'}.`;
  const [whole, cents] = amount.split('.');
  if (cents !== undefined) return cents.length < 2 ? amount + padKey : amount;
  if (whole === '0') return padKey;
  return whole.length < 9 ? amount + padKey : amount;
}

/** "1250.5" as "1,250.5", leaving a half-typed number as it is. */
export function groupDigits(amount: string): string {
  const [whole, ...rest] = amount.split('.');
  return [whole.replace(/\B(?=(\d{3})+$)/g, ','), ...rest].join('.');
}
