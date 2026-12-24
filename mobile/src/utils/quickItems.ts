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

/** Reads "12.50", "12,50" and "1,250.00". Returns null when it is not an amount above zero. */
export function parseAmount(text: string): number | null {
  const clean = text.replace(/\s/g, '');
  const commaIsDecimal = /^\d*,\d{1,2}$/.test(clean);
  const plain = commaIsDecimal ? clean.replace(',', '.') : clean.replace(/,(?=\d{3}(\D|$))/g, '');
  if (!/^(\d+\.?\d*|\.\d+)$/.test(plain)) return null;
  const value = Number(plain);
  return value > 0 ? value : null;
}
