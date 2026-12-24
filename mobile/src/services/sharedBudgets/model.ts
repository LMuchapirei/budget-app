import type {
  Budget,
  SharedBudget,
  SharedBudgetCore,
  SharedEntry,
  SharedMember,
  Transaction,
} from '../../types';

export const LIMITS = {
  members: 12,
  removedMembers: 50,
  /** Above this a month is published as daily totals to keep codes scannable. */
  publishedEntries: 200,
  /** Largest month accepted from a peer: 31 days in every supported currency. */
  acceptedEntries: 400,
  nameLength: 40,
  noteLength: 40,
  amount: 1e10,
} as const;

export function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function shiftMonth(month: string, by: number): string {
  const [year, index] = month.split('-').map(Number);
  return monthKey(new Date(year, index - 1 + by, 1));
}

/** Months that are published: this one and the one before. */
export function publishedMonths(now: Date): string[] {
  const current = monthKey(now);
  return [shiftMonth(current, -1), current];
}

/** Months kept from peers. One ahead allows for time zones at a month's end. */
function keptMonths(now: Date): Set<string> {
  return new Set([...publishedMonths(now), shiftMonth(monthKey(now), 1)]);
}

export function nextRevision(previous: number, now: Date): number {
  return Math.max(previous + 1, Math.floor(now.getTime() / 1000));
}

export function cleanText(value: string, maxLength: number): string {
  // Spread, not slice, so an emoji is never cut in half.
  return [...value.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim()]
    .slice(0, maxLength)
    .join('')
    .trim();
}

export interface OwnSpendingSource {
  budget: Budget;
  transactions: Transaction[];
  defaultLedgerId: string;
  currencyForLedger: (ledgerId: string) => string;
}

/** The expenses on this phone that count toward a budget in one month. */
export function ownEntries(source: OwnSpendingSource, month: string): SharedEntry[] {
  const { budget, transactions, defaultLedgerId, currencyForLedger } = source;
  const entries: SharedEntry[] = [];
  for (const t of transactions) {
    if (t.type !== 'expense' || t.transferPairId) continue;
    if (t.category !== budget.category || !t.date.startsWith(`${month}-`)) continue;
    const ledgerId = t.ledgerId ?? defaultLedgerId;
    if (budget.ledgerId && ledgerId !== budget.ledgerId) continue;
    const amount = Math.round((Number(t.amount) || 0) * 100) / 100;
    if (amount <= 0 || amount > LIMITS.amount) continue;
    entries.push({
      day: Number(t.date.slice(8, 10)),
      amount,
      currencyCode: currencyForLedger(ledgerId),
      note: t.description,
    });
  }
  return entries.sort((a, b) => a.day - b.day);
}

function forPublishing(entries: SharedEntry[], shareNotes: boolean): SharedEntry[] {
  if (entries.length > LIMITS.publishedEntries) {
    const totals = new Map<string, SharedEntry>();
    for (const { day, amount, currencyCode } of entries) {
      const key = `${day}:${currencyCode}`;
      const total = (totals.get(key)?.amount ?? 0) + amount;
      totals.set(key, { day, currencyCode, amount: Math.round(total * 100) / 100 });
    }
    return [...totals.values()];
  }
  return entries.map(({ note, ...entry }) => {
    const clean = shareNotes && note ? cleanText(note, LIMITS.noteLength) : '';
    return clean ? { ...entry, note: clean } : entry;
  });
}

/** Refresh this phone's own part of a shared budget before showing its code. */
export function publish(
  shared: SharedBudget,
  self: { id: string; name: string },
  source: OwnSpendingSource,
  now: Date,
): SharedBudget {
  const previous = shared.members.find((m) => m.id === self.id);
  const months: SharedMember['months'] = {};
  for (const month of publishedMonths(now)) {
    const entries = forPublishing(ownEntries(source, month), shared.shareNotes);
    if (entries.length > 0) months[month] = entries;
  }
  const me: SharedMember = {
    id: self.id,
    name: self.name,
    revision: nextRevision(previous?.revision ?? 0, now),
    months,
  };

  let next: SharedBudget = {
    ...shared,
    members: previous
      ? shared.members.map((m) => (m.id === self.id ? me : m))
      : [...shared.members, me],
  };

  if (shared.ownerId === self.id) {
    const name = cleanText(source.budget.category, LIMITS.nameLength);
    const cap = Math.round(source.budget.amount * 100) / 100;
    if (name !== shared.name || cap !== shared.cap) {
      next = { ...next, name, cap, revision: nextRevision(shared.revision, now) };
    }
  }
  return next;
}

export interface MergeResult {
  shared: SharedBudget;
  /** Members whose figures were new to this phone. */
  updated: string[];
  /** The owner has removed the person using this phone. */
  selfRemoved: boolean;
}

/** Fold a scanned copy into ours. Safe to repeat and to apply in any order. */
export function merge(
  local: SharedBudget,
  incoming: SharedBudgetCore,
  selfId: string,
  now: Date,
): MergeResult {
  // The owner never takes budget details from a peer, and nobody accepts a
  // change of owner.
  const takeDetails =
    local.ownerId !== selfId &&
    incoming.ownerId === local.ownerId &&
    incoming.revision > local.revision;
  const { name, cap, currencyCode, revision, removedMembers } = takeDetails
    ? incoming
    : local;

  const removed = new Set(removedMembers.map((m) => m.id));
  const months = keptMonths(now);
  const byId = new Map(local.members.map((m) => [m.id, m]));
  const updated: string[] = [];

  for (const member of incoming.members) {
    if (member.id === selfId || removed.has(member.id)) continue;
    const known = byId.get(member.id);
    if (known ? member.revision <= known.revision : byId.size >= LIMITS.members) continue;
    byId.set(member.id, member);
    updated.push(member.name);
  }

  const members = [...byId.values()]
    .filter((m) => !removed.has(m.id))
    .map((m) => ({
      ...m,
      months: Object.fromEntries(
        Object.entries(m.months).filter(([month]) => months.has(month)),
      ),
    }));

  return {
    shared: { ...local, name, cap, currencyCode, revision, removedMembers, members },
    updated,
    selfRemoved: removed.has(selfId),
  };
}

/** Whether merging would change anything. */
export function hasNews(local: SharedBudget, incoming: SharedBudgetCore, selfId?: string): boolean {
  if (local.ownerId !== selfId && incoming.revision > local.revision) return true;
  const removed = new Set(local.removedMembers.map((m) => m.id));
  return incoming.members.some(
    (m) =>
      m.id !== selfId &&
      !removed.has(m.id) &&
      m.revision > (local.members.find((known) => known.id === m.id)?.revision ?? -1),
  );
}

/** Owner only: stop counting and relaying someone. */
export function removeMember(shared: SharedBudget, memberId: string, now: Date): SharedBudget {
  const member = shared.members.find((m) => m.id === memberId);
  if (!member || memberId === shared.ownerId) return shared;
  return {
    ...shared,
    revision: nextRevision(shared.revision, now),
    members: shared.members.filter((m) => m.id !== memberId),
    removedMembers: [
      ...shared.removedMembers.filter((m) => m.id !== memberId),
      { id: member.id, name: member.name },
    ].slice(-LIMITS.removedMembers),
  };
}

/** Owner only: let a removed person join again. */
export function allowMember(shared: SharedBudget, memberId: string, now: Date): SharedBudget {
  return {
    ...shared,
    revision: nextRevision(shared.revision, now),
    removedMembers: shared.removedMembers.filter((m) => m.id !== memberId),
  };
}
