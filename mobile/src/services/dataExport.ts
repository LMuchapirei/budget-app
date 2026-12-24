import { buildBackup } from './backup';
import { shareExport } from './backup/files';
import { storage } from './storage';
import type { Transaction } from '../types';

export interface ExportResult {
  shared: boolean;
  uri: string;
  filename: string;
}

const pad = (n: number) => n.toString().padStart(2, '0');

const timestampSlug = () => {
  const d = new Date();
  return (
    `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}` +
    `-${pad(d.getHours())}${pad(d.getMinutes())}`
  );
};

export async function exportBackupJson(): Promise<ExportResult & { photosLeftOut: number }> {
  const { content, photosLeftOut } = await buildBackup({ withPhotos: true });
  const result = await shareExport(`the-budget-backup-${timestampSlug()}.json`, content, {
    mimeType: 'application/json',
    UTI: 'public.json',
    dialogTitle: 'Save your Budget backup',
  });
  return { ...result, photosLeftOut };
}

const csvEscape = (v: unknown): string => {
  if (v === null || v === undefined) return '';
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function exportTransactionsCsv(): Promise<ExportResult> {
  const [transactions, ledgers, categories] = await Promise.all([
    storage.getTransactions(),
    storage.getLedgers(),
    storage.getCategories(),
  ]);

  const ledgerById = new Map(ledgers.map((l) => [l.id, l]));
  const categoryNameById = new Map(categories.map((c) => [c.id, c.title]));

  const headers = [
    'date',
    'type',
    'amount',
    'currency',
    'account',
    'category',
    'description',
    'recurring',
    'transfer',
  ];

  const lines = [headers.join(',')];
  for (const tx of transactions as Transaction[]) {
    const ledger = tx.ledgerId ? ledgerById.get(tx.ledgerId) : undefined;
    const categoryLabel = categoryNameById.get(tx.category) ?? tx.category;
    lines.push(
      [
        csvEscape(tx.date),
        csvEscape(tx.type),
        csvEscape(tx.amount),
        csvEscape(ledger?.currencyCode ?? ''),
        csvEscape(ledger?.name ?? ''),
        csvEscape(categoryLabel),
        csvEscape(tx.description ?? ''),
        csvEscape(tx.recurring ? 'yes' : ''),
        csvEscape(tx.transferPairId ? (tx.transferDirection ?? 'transfer') : ''),
      ].join(','),
    );
  }

  return shareExport(`the-budget-transactions-${timestampSlug()}.csv`, lines.join('\r\n'), {
    mimeType: 'text/csv',
    UTI: 'public.comma-separated-values-text',
    dialogTitle: 'Save your transaction CSV',
  });
}
