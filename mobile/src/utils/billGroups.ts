import type { ScheduledOccurrence } from '../types';
import { isOpen } from './leftToSpend';
import { formatISODate, parseISODate } from './recurring';

export interface BillGroups {
  late: ScheduledOccurrence[];
  /** Today and the next seven days. */
  week: ScheduledOccurrence[];
  later: ScheduledOccurrence[];
  income: ScheduledOccurrence[];
  /** Paid or received, newest first. */
  paid: ScheduledOccurrence[];
  skipped: ScheduledOccurrence[];
  /** What this month's totals are made of. Late bills from before count as still to pay. */
  month: { paid: ScheduledOccurrence[]; toPay: ScheduledOccurrence[] };
}

/** Every scheduled payment lands in exactly one list, so none can go missing. */
export function groupBills(occurrences: ScheduledOccurrence[], today: string): BillGroups {
  const now = parseISODate(today);
  const from = formatISODate(new Date(now.getFullYear(), now.getMonth(), 1));
  const until = formatISODate(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  const groups: BillGroups = {
    late: [], week: [], later: [], income: [], paid: [], skipped: [], month: { paid: [], toPay: [] },
  };
  for (const o of [...occurrences].sort((a, b) => a.dueDate.localeCompare(b.dueDate))) {
    if (o.status === 'skipped') groups.skipped.push(o);
    else if (!isOpen(o)) groups.paid.unshift(o);
    else if (o.type === 'income') groups.income.push(o);
    else if (o.daysUntilDue < 0) groups.late.push(o);
    else if (o.daysUntilDue <= 7) groups.week.push(o);
    else groups.later.push(o);
  }
  // By the day it was paid, like everything else spent this month.
  groups.month.paid = groups.paid.filter((o) => o.type === 'expense' && o.dueDate >= from && o.dueDate <= until);
  groups.month.toPay = [...groups.late, ...groups.week, ...groups.later].filter((o) => o.dueDate <= until);
  return groups;
}
