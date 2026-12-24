import type {
  Budget,
  CustomCategory,
  Goal,
  LedgerAccount,
  PaymentEvidence,
  ReportingCurrency,
  ScheduledOccurrenceRecord,
  SharedBudget,
  ShareProfile,
  Transaction,
  TransactionEditHistory,
} from '../../types';
import { decodeFile, encodeFile } from '../sharedBudgets/codec';
import type { ThemePreferencesPayload } from '../storage';

export const SCHEMA_VERSION = 1;

export interface BackupData {
  transactions: Transaction[];
  ledgers: LedgerAccount[];
  activeLedger: string | null;
  transactionEditHistory: TransactionEditHistory[];
  categories: CustomCategory[];
  reportingCurrency: ReportingCurrency | null;
  budgets: Budget[];
  goals: Goal[];
  scheduledOccurrenceRecords: ScheduledOccurrenceRecord[];
  paymentEvidence: PaymentEvidence[];
  sharedBudgets: SharedBudget[];
  shareProfile: ShareProfile | null;
  themePreferences: ThemePreferencesPayload | null;
}

/** Receipt photo as base64, keyed by the payment evidence it belongs to, or by `receiptKey` for an entry. */
export type BackupPhotos = Record<string, { extension: string; base64: string }>;

export const receiptKey = (transactionId: string) => `entry:${transactionId}`;

export interface ParsedBackup {
  data: BackupData;
  photos: BackupPhotos;
  exportedAt?: string;
  /** Damaged records that were left out. */
  skipped: number;
}

export class BackupError extends Error {}

type Raw = Record<string, unknown>;

const isObject = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string';
const isId = (value: unknown): value is string => isText(value) && value.length > 0;
const isAmount = (value: unknown) => Number.isFinite(typeof value === 'string' ? Number(value) : value);
const isDay = (value: unknown) => isText(value) && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value);
const oneOf = (value: unknown, options: string[]) => isText(value) && options.includes(value);
const optional = (value: unknown, check: (v: unknown) => boolean) => value === undefined || value === null || check(value);

const FREQUENCIES = ['daily', 'weekly', 'monthly', 'yearly'];

const isTransaction = (t: Raw) =>
  isId(t.id) &&
  oneOf(t.type, ['income', 'expense']) &&
  isAmount(t.amount) &&
  isText(t.description) &&
  isId(t.category) &&
  isDay(t.date) &&
  optional(t.ledgerId, isId) &&
  optional(t.note, isText) &&
  optional(t.receiptUri, isText) &&
  optional(t.details, (d) => isObject(d) && Object.values(d).every(isText)) &&
  optional(
    t.recurringSchedule,
    (s) =>
      isObject(s) && oneOf(s.frequency, FREQUENCIES) && isAmount(s.interval) && isDay(s.startDate) && optional(s.endDate, (d) => d === '' || isDay(d)),
  );

const isLedger = (l: Raw) =>
  isId(l.id) && isId(l.name) && optional(l.currencyCode, isText) && optional(l.openingBalance, isAmount);

const isSharedBudget = (s: Raw) => {
  if (!isId(s.budgetId)) return false;
  try {
    // The scanner's checks already cover every field that matters.
    decodeFile(encodeFile(s as unknown as SharedBudget));
    return true;
  } catch {
    return false;
  }
};

/** Read and check a backup. Throws BackupError with a message for the user. */
export function parseBackup(content: string): ParsedBackup {
  let raw: unknown;
  try {
    raw = JSON.parse(content);
  } catch {
    throw new BackupError('That file is not a backup from Homwe.');
  }
  if (!isObject(raw) || !isObject(raw.app) || raw.app.name !== 'the-budget' || !isObject(raw.data)) {
    throw new BackupError(
      isObject(raw) && raw.type === 'the-budget-shared-update'
        ? 'That is a shared budget file, not a backup. Open it with “Join a shared budget”.'
        : 'That file is not a backup from Homwe.',
    );
  }
  if (typeof raw.schemaVersion !== 'number' || raw.schemaVersion > SCHEMA_VERSION) {
    throw new BackupError('This backup is from a newer version of the app. Update the app and try again.');
  }

  const source = raw.data;
  let skipped = 0;
  const list = <T>(value: unknown, valid: (item: Raw) => boolean): T[] => {
    // Older backups lack newer sections, which is fine.
    if (value === undefined || value === null) return [];
    if (!Array.isArray(value)) throw new BackupError('That backup is damaged and can’t be restored.');
    const seen = new Set<unknown>();
    const kept = value.filter((item) => {
      const ok = isObject(item) && valid(item) && !seen.has(item.id);
      if (ok) seen.add(item.id);
      return ok;
    });
    skipped += value.length - kept.length;
    return kept as T[];
  };

  if (!Array.isArray(source.transactions) || !Array.isArray(source.ledgers)) {
    throw new BackupError('That backup is damaged and can’t be restored.');
  }

  const ledgers = list<LedgerAccount>(source.ledgers, isLedger);
  const ledgerIds = new Set(ledgers.map((l) => l.id));
  const defaultLedger = ledgers.find((l) => l.isDefault) ?? ledgers[0];
  const transactions = list<Transaction>(source.transactions, isTransaction).map((t) => ({
    ...t,
    amount: Number(t.amount),
    // An entry whose account is missing would silently drop out of every balance.
    ledgerId: t.ledgerId && ledgerIds.has(t.ledgerId) ? t.ledgerId : defaultLedger?.id,
  }));
  if (source.transactions.length > 0 && transactions.length === 0) {
    throw new BackupError('That backup is damaged and can’t be restored.');
  }

  const budgets = list<Budget>(source.budgets, (b) => isId(b.id) && isId(b.category) && isAmount(b.amount));
  const budgetIds = new Set(budgets.map((b) => b.id));
  const profile = source.shareProfile;
  const shareProfile =
    isObject(profile) && isText(profile.id) && /^[A-Za-z0-9_-]{16}$/.test(profile.id) && isId(profile.name)
      ? (profile as unknown as ShareProfile)
      : null;
  const theme = source.themePreferences;
  const currency = source.reportingCurrency;

  const photos: BackupPhotos = {};
  if (isObject(raw.photos)) {
    for (const [id, photo] of Object.entries(raw.photos)) {
      if (
        isObject(photo) &&
        isText(photo.extension) &&
        /^[a-z0-9]{1,5}$/i.test(photo.extension) &&
        isText(photo.base64)
      ) {
        photos[id] = { extension: photo.extension, base64: photo.base64 };
      }
    }
  }

  return {
    data: {
      transactions,
      ledgers: ledgers.map((l) => ({ ...l, isDefault: l.id === defaultLedger?.id })),
      activeLedger: isText(source.activeLedger) ? source.activeLedger : null,
      transactionEditHistory: list(
        source.transactionEditHistory,
        (e) =>
          isId(e.id) &&
          isId(e.transactionId) &&
          isText(e.editedAt) &&
          isObject(e.before) &&
          isTransaction(e.before) &&
          isObject(e.after) &&
          isTransaction(e.after),
      ),
      categories: list(
        source.categories,
        (c) => isId(c.id) && isId(c.title) && oneOf(c.type, ['income', 'expense']) && isText(c.color),
      ),
      reportingCurrency:
        isObject(currency) && isText(currency.code) && isText(currency.symbol)
          ? { code: currency.code, symbol: currency.symbol }
          : null,
      budgets,
      goals: list(source.goals, (g) => isId(g.id) && isId(g.name) && isAmount(g.targetAmount)),
      scheduledOccurrenceRecords: list<ScheduledOccurrenceRecord>(
        source.scheduledOccurrenceRecords,
        (r) =>
          isId(r.id) &&
          isId(r.sourceTransactionId) &&
          isDay(r.originalDueDate) &&
          isDay(r.effectiveDueDate) &&
          oneOf(r.status, ['pending', 'confirmed', 'skipped', 'postponed']),
        // Reminders belong to the phone that made them. The app schedules new ones.
      ).map(({ notificationId, notificationScheduledAt, ...record }) => record),
      paymentEvidence: list(
        source.paymentEvidence,
        (e) => isId(e.id) && isId(e.occurrenceId) && isText(e.type) && isText(e.createdAt) && optional(e.attachmentUri, isText),
      ),
      sharedBudgets: shareProfile
        ? list<SharedBudget>(source.sharedBudgets, (s) => isSharedBudget(s) && budgetIds.has(s.budgetId as string))
        : [],
      shareProfile,
      themePreferences:
        isObject(theme) && isText(theme.preset) && oneOf(theme.mode, ['system', 'light', 'dark'])
          ? {
              preset: theme.preset,
              mode: theme.mode as ThemePreferencesPayload['mode'],
              accent: isText(theme.accent) && /^#[0-9a-f]{6}$/i.test(theme.accent) ? theme.accent : null,
              fontPair: isText(theme.fontPair) ? theme.fontPair : undefined,
              navStyle: theme.navStyle === 'top' ? 'top' : 'bottom',
              look: theme.look === 'classic' ? 'classic' : 'modern',
            }
          : null,
    },
    photos,
    exportedAt: isText(raw.exportedAt) && !Number.isNaN(Date.parse(raw.exportedAt)) ? raw.exportedAt : undefined,
    skipped,
  };
}
