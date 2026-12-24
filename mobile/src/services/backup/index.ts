import { cancelAllOccurrenceReminders } from '../scheduledNotifications';
import { storage } from '../storage';
import {
  deletePhotosExcept,
  deleteSafetyCopy,
  isLocalPhoto,
  readPhoto,
  readSafetyCopy,
  saveSafetyCopy,
  writePhoto,
} from './files';
import type { BackupPhotos, ParsedBackup } from './format';
import { SCHEMA_VERSION, parseBackup, receiptKey } from './format';

/** Photos are held in memory as text, so very large collections are capped. */
const MAX_PHOTO_CHARS = 30 * 1024 * 1024;

export interface BuiltBackup {
  content: string;
  /** Photos that did not fit or could not be read. */
  photosLeftOut: number;
}

export async function buildBackup({ withPhotos }: { withPhotos: boolean }): Promise<BuiltBackup> {
  const [
    transactions,
    ledgers,
    activeLedger,
    transactionEditHistory,
    categories,
    reportingCurrency,
    budgets,
    goals,
    scheduledOccurrenceRecords,
    paymentEvidence,
    sharedBudgets,
    shareProfile,
    themePreferences,
  ] = await Promise.all([
    storage.getTransactions(),
    storage.getLedgers(),
    storage.getActiveLedger(),
    storage.getTransactionEditHistory(),
    storage.getCategories(),
    storage.getReportingCurrency(),
    storage.getBudgets(),
    storage.getGoals(),
    storage.getScheduledOccurrenceRecords(),
    storage.getPaymentEvidence(),
    storage.getSharedBudgets(),
    storage.getShareProfile(),
    storage.getThemePreferences(),
  ]);

  const photos: BackupPhotos = {};
  let photosLeftOut = 0;
  if (withPhotos) {
    let size = 0;
    const wanted = [
      ...paymentEvidence.map(({ id, attachmentUri }) => ({ id, attachmentUri })),
      ...transactions.map(({ id, receiptUri }) => ({ id: receiptKey(id), attachmentUri: receiptUri })),
    ];
    for (const { id, attachmentUri } of wanted) {
      if (!attachmentUri) continue;
      const base64 = await readPhoto(attachmentUri);
      if (!base64 || size + base64.length > MAX_PHOTO_CHARS) {
        photosLeftOut += 1;
        continue;
      }
      size += base64.length;
      const extension = /\.([a-z0-9]{1,5})$/i.exec(attachmentUri)?.[1] ?? 'jpg';
      photos[id] = { extension, base64 };
    }
  }

  return {
    photosLeftOut,
    content: JSON.stringify({
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      // The app's original name. Existing backups carry it, so it must not change.
      app: { name: 'the-budget', platform: 'mobile' },
      data: {
        transactions,
        ledgers,
        activeLedger,
        transactionEditHistory,
        categories,
        reportingCurrency,
        budgets,
        goals,
        scheduledOccurrenceRecords,
        paymentEvidence,
        sharedBudgets,
        shareProfile,
        themePreferences,
      },
      photos,
    }),
  };
}

async function apply({ data, photos }: ParsedBackup): Promise<void> {
  const paymentEvidence = [];
  for (const [index, evidence] of data.paymentEvidence.entries()) {
    const { attachmentUri, ...rest } = evidence;
    const photo = photos[evidence.id];
    if (photo) {
      const uri = await writePhoto(`restored-${Date.now()}-${index}.${photo.extension}`, photo.base64);
      paymentEvidence.push({ ...rest, attachmentUri: uri });
    } else if (attachmentUri && (await isLocalPhoto(attachmentUri))) {
      paymentEvidence.push(evidence);
    } else {
      paymentEvidence.push(rest);
    }
  }
  const transactions = [];
  for (const [index, transaction] of data.transactions.entries()) {
    const { receiptUri, ...rest } = transaction;
    const photo = photos[receiptKey(transaction.id)];
    if (photo) {
      const uri = await writePhoto(`restored-entry-${Date.now()}-${index}.${photo.extension}`, photo.base64);
      transactions.push({ ...rest, receiptUri: uri });
    } else if (receiptUri && (await isLocalPhoto(receiptUri))) {
      transactions.push(transaction);
    } else {
      transactions.push(rest);
    }
  }
  await storage.replaceAll({ ...data, transactions, paymentEvidence });
  // Only after the new data is safely stored.
  await cancelAllOccurrenceReminders().catch(() => undefined);
}

/**
 * Replace everything with a backup. The current data is kept aside first, so
 * the restore can be undone. Reload the app's providers afterwards.
 */
export async function restoreBackup(backup: ParsedBackup): Promise<void> {
  const [evidence, entries] = await Promise.all([storage.getPaymentEvidence(), storage.getTransactions()]);
  const inUse = [...evidence.map((e) => e.attachmentUri), ...entries.map((t) => t.receiptUri)];
  // Drops photos only the previous safety copy still needed.
  await deletePhotosExcept(
    new Set(inUse.filter((uri): uri is string => Boolean(uri))),
  ).catch(() => undefined);
  await saveSafetyCopy((await buildBackup({ withPhotos: false })).content);
  await apply(backup);
}

export async function undoRestore(): Promise<void> {
  await apply(parseBackup(await readSafetyCopy()));
  await deleteSafetyCopy();
}
