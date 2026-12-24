import type { Transaction, TxType } from '../types';
import { electricityDetails, parseElectricityMessage } from './electricityMessage';
import { formatISODate } from './recurring';

/** A payment found in the text of an SMS or email. */
export interface ParsedPayment {
  type: TxType;
  amount: number;
  /** Undefined when the message gives no currency. */
  currencyCode?: string;
  description: string;
  /** Date written in the message, if there is one we can trust. */
  date?: string;
  /** Units, token and meter number from an electricity message. */
  details?: Record<string, string>;
}

const CURRENCIES: Record<string, string> = {
  us$: 'USD', usd: 'USD', $: 'USD', zwg: 'ZWG', zig: 'ZWG', zwl: 'ZWL', zar: 'ZAR', r: 'ZAR',
  eur: 'EUR', '€': 'EUR', gbp: 'GBP', '£': 'GBP', kes: 'KES', ksh: 'KES', bwp: 'BWP',
};

const CODE = 'US\\$|USD|ZWG|ZiG|ZWL|ZAR|KES|Ksh|BWP|EUR|GBP|R|\\$|€|£';
const NUMBER = '\\d{1,3}(?:,\\d{3})+(?:\\.\\d{1,2})?|\\d{1,3}(?: \\d{3})+\\.\\d{2}|\\d+(?:\\.\\d{1,2})?';
const MONEY = new RegExp(
  `(?<![A-Za-z0-9$])(${CODE})\\.?\\s?-?(${NUMBER})(?![\\d])|(?<![\\d.,])(${NUMBER})\\s?(USD|ZWG|ZiG|ZWL|ZAR|KES|EUR|GBP)\\b`,
  'gi',
);

/** Messages that mention money but where no money moved. */
const NOT_A_PAYMENT =
  /\b(otp|one[- ]time (?:pin|password|code)|verification code|declined|failed|unsuccessful|insufficient|not successful|could not|reversed|reversal|cancelled|is due|due on|due date|will be (?:debited|charged|deducted)|has requested|requesting|you qualify|pre-?approved|apply now|stand a chance|win)\b/i;

const MONEY_IN = /\b(received|credited|refund(?:ed)?|deposit(?:ed)?|money in|cash ?in|credit of)\b/i;
const MONEY_OUT =
  /\b(sent|debited|debit of|purchased?|withdrawn|withdrawal|withdrew|cash ?out|bought|spent|transferred|money out)\b/i;
const MONEY_OUT_WEAK = /\b(paid|payment|charged|debit order)\b/i;

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** A shop or landlord confirming that they got our money. */
const THEY_GOT_PAID = /\b(?:received your (?:payment|order)|your payment (?:has been |was )?received|payment received\W+thank you|thank you for (?:your|the) payment)\b/i;

function findDirection(text: string): TxType | null {
  if (THEY_GOT_PAID.test(text)) return 'expense';
  const incoming = text.search(MONEY_IN);
  const outgoing = text.search(MONEY_OUT);
  if (incoming >= 0 && outgoing >= 0) return incoming < outgoing ? 'income' : 'expense';
  if (incoming >= 0) return 'income';
  if (outgoing >= 0 || MONEY_OUT_WEAK.test(text)) return 'expense';
  return null;
}

/** The first amount that is not a balance, limit or fee. */
function findAmount(text: string): { amount: number; currencyCode?: string } | null {
  let previousEnd = 0;
  for (const match of text.matchAll(MONEY)) {
    const before = text.slice(Math.max(previousEnd, match.index - 32), match.index);
    const after = text.slice(match.index + match[0].length, match.index + match[0].length + 12);
    previousEnd = match.index + match[0].length;
    if (/\b(bal|balance|avail|available|limit|remaining|fee|fees|charges?|cost|tax|levy|imtt)\b/i.test(before)) {
      continue;
    }
    if (/^\s*(available|avail|balance|fee)\b/i.test(after)) continue;
    const amount = Number((match[2] ?? match[3]).replace(/[, ]/g, ''));
    if (!(amount > 0)) continue;
    return { amount, currencyCode: CURRENCIES[(match[1] ?? match[4]).toLowerCase()] };
  }
  return null;
}

function tidyName(raw: string): string {
  const name = raw
    .replace(/\s+(?:on|ref|reference|approval|from|using|card|avail|bal|new|txn|transaction|for|via|date|at|a\/c|acc)\b.*$/i, '')
    .replace(/[\s*+x\d-]*\d{3,}.*$/i, '')
    .replace(/\s+\d{1,2}(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec).*$/i, '')
    .replace(/[*_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (name.length < 2 || /^(your|you|the|a\/c|acc|account|cheq|savings|my)\b/i.test(name)) return '';
  const shouting = name === name.toUpperCase();
  return (shouting ? name.toLowerCase().replace(/(^|[\s&'/-])[a-z]/g, (c) => c.toUpperCase()) : name).slice(0, 40);
}

function findDescription(text: string, type: TxType): string {
  if (type === 'expense') {
    if (/\bairtime\b/i.test(text)) return 'Airtime';
    if (/\b(data|bundle)s?\b/i.test(text) && /\bbought|purchased?\b/i.test(text)) return 'Data bundle';
    if (/\b(zesa|zetdc|electricity)\b/i.test(text)) return 'Electricity';
  }
  const patterns =
    type === 'income'
      ? [/\bfrom:?\s+([^.;,\n]{2,60})/gi]
      : [
          /\bmerchant(?: name)?:\s*([^.;,\n]{2,60})/gi,
          /(?:@|\bat|\bto)\s+([^.;,\n]{2,60})/gi,
          /\bpurchase;\s*([^.;,\n]{2,60})/gi,
          /\bfrom\s+([^.;,\n]{2,60})/gi,
        ];
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const name = tidyName(match[1]);
      if (name) return name;
    }
  }
  if (type === 'income') return 'Money received';
  return /\b(cash ?out|withdraw)/i.test(text) ? 'Cash withdrawal' : 'Payment';
}

function findDate(text: string, today: string): string | undefined {
  const year = Number(today.slice(0, 4));
  const candidates: [number, number, number][] = [];
  const iso = text.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (iso) candidates.push([Number(iso[1]), Number(iso[2]), Number(iso[3])]);
  const numeric = text.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2}|\d{2})\b/);
  if (numeric) {
    const [a, b, y] = [Number(numeric[1]), Number(numeric[2]), (Number(numeric[3]) % 100) + 2000];
    candidates.push([y, b, a]);
    // 12/24/2026 can only be month first.
    if (b > 12) candidates.push([y, a, b]);
  }
  const monthFirst = text.match(
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d{2})\b/i,
  );
  if (monthFirst) {
    candidates.push([
      Number(monthFirst[3]),
      MONTHS.indexOf(monthFirst[1].toLowerCase()) + 1,
      Number(monthFirst[2]),
    ]);
  }
  const named = text.match(
    /\b(\d{1,2})[\s-]?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s,-]*(20\d{2})?\b/i,
  );
  if (named) {
    const month = MONTHS.indexOf(named[2].toLowerCase()) + 1;
    if (named[3]) candidates.push([Number(named[3]), month, Number(named[1])]);
    else candidates.push([year, month, Number(named[1])], [year - 1, month, Number(named[1])]);
  }
  const earliest = `${year - 1}${today.slice(4)}`;
  for (const [y, m, d] of candidates) {
    const date = new Date(y, m - 1, d);
    if (date.getMonth() !== m - 1 || date.getDate() !== d) continue;
    const value = formatISODate(date);
    if (value <= today && value >= earliest) return value;
  }
  return undefined;
}

/** Said anywhere in an email, these mean no money moved. */
const EMAIL_NOT_PAID =
  /\b(otp|one[- ]time (?:pin|password|code)|verification code|(?:payment|transaction|purchase|card|transfer|order) (?:was |has been |is |could not be )?(?:declined|failed|unsuccessful|cancelled|reversed|processed)|insufficient funds|payment failed|action required)\b/i;
const EMAIL_SUCCEEDED = /\b(?:payment|transaction|order|purchase|transfer) (?:was |has been |is )?processed\b/i;
/** Next to the amount, these mean it is still to be paid, or an advert. */
const NOT_YET =
  /\b(due|will be|upcoming|outstanding|overdue|please pay|pay now|you owe|owing|save|off|win|up to|from only|qualify|estimate|quote)\b/i;
const EMAIL_IN =
  /\b(you(?:'ve| have)? (?:received|been paid)|(?:paid|sent) you|has been credited|was credited|credited to your|refund(?:ed)?|payout|deposited)\b/i;
const EMAIL_OUT =
  /\b(you(?:'ve| have)? (?:paid|sent|spent)|your (?:payment|order|receipt|purchase)|receipt|debited|purchase|payment (?:confirmation|successful|made)|proof of payment|successful payment|order (?:confirmation|summary))\b/i;
const AMOUNT_LABELS = [
  /\b(?:grand total|total paid|amount paid|total charged|amount charged|total amount paid|you paid|you(?:'ve| have) (?:paid|sent|received)|amount received)\W*$/i,
  /\b(?:order total|total amount|transaction amount|payment amount|amount debited|amount credited|payment of|total)\W*$/i,
  /\bamount\W*$/i,
];
const OTHER_AMOUNT =
  /\b(sub-?total|items? total|tax|vat|levy|fee|fees|charges?|delivery|shipping|discount|tip|bal|balance|avail|available|limit|saved|savings|points|due)\W*(?:total)?\W*$/i;

function emailPayment(text: string, today: string): ParsedPayment | null {
  if (EMAIL_NOT_PAID.test(text) && !EMAIL_SUCCEEDED.test(text)) return null;
  const incoming = text.search(EMAIL_IN);
  const outgoing = text.search(EMAIL_OUT);
  const type: TxType | null = THEY_GOT_PAID.test(text)
    ? 'expense'
    : incoming >= 0 && (outgoing < 0 || incoming < outgoing)
    ? 'income'
    : outgoing >= 0
    ? 'expense'
    : findDirection(text);
  if (!type) return null;

  // Emails list items, taxes and totals. Prefer the amount with the best label.
  let best: { rank: number; amount: number; currencyCode?: string } | null = null;
  for (const match of text.matchAll(MONEY)) {
    const end = match.index + match[0].length;
    const label = text.slice(Math.max(0, match.index - 40), match.index).replace(/\s+/g, ' ');
    if (OTHER_AMOUNT.test(label)) continue;
    const lineStart = text.lastIndexOf('\n', match.index) + 1;
    const lineEnd = text.indexOf('\n', end);
    const line = text.slice(Math.max(lineStart, match.index - 160), Math.min(lineEnd < 0 ? text.length : lineEnd, end + 80));
    if (NOT_YET.test(line)) continue;
    let rank = AMOUNT_LABELS.findIndex((words) => words.test(label));
    if (rank < 0) {
      if (!EMAIL_IN.test(line) && !EMAIL_OUT.test(line) && !findDirection(line)) continue;
      rank = AMOUNT_LABELS.length;
    }
    const amount = Number((match[2] ?? match[3]).replace(/[, ]/g, ''));
    if (amount > 0 && (!best || rank < best.rank)) {
      best = { rank, amount, currencyCode: CURRENCIES[(match[1] ?? match[4]).toLowerCase()] };
    }
  }
  if (!best) return null;
  const { amount, currencyCode } = best;
  return { type, amount, currencyCode, description: emailDescription(text, type), date: findDate(text, today) };
}

function emailDescription(text: string, type: TxType): string {
  const patterns = [
    /\b(?:merchant|payee|paid to|beneficiary|biller|seller|store|recipient)(?: name)?\s*[:\n]\s*([^\n.;,]{2,60})/gi,
    ...(type === 'income' ? [/\b(?:sender|payer|paid by|received from)\s*[:\n]?\s*([^\n.;,]{2,60})/gi] : []),
    /\b(?:[Rr]eceipt|[Oo]rder|[Pp]urchase|[Ii]nvoice|[Pp]ayment)(?: confirmation)? (?:from|at|to|with):?\s+([A-Z][^\n.;,!]{1,60})/g,
    /\b(?:shopping|ordering|paying|riding|travelling) (?:at|with|from)\s+([A-Z][^\n.;,!]{1,60})/g,
  ];
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const name = tidyName(match[1]);
      if (name) return name;
    }
  }
  return findDescription(text, type);
}

/** Long, or laid out over several lines, unlike an SMS. */
const looksLikeEmail = (text: string) =>
  text.length > 500 || text.split('\n').filter((line) => line.trim()).length >= 4;

/** Null when the text is not a completed payment. Better to miss one than invent one. */
export function parsePaymentMessage(text: string, today: string): ParsedPayment | null {
  const clean = text.replace(/[\u200b-\u200f\u202a-\u202e]/g, '').replace(/\u00a0/g, ' ').trim();
  if (clean.length < 8 || clean.length > 100000) return null;
  const electricity = parseElectricityMessage(clean);
  if (electricity?.total) {
    return {
      type: 'expense',
      amount: electricity.total,
      currencyCode: electricity.currencyCode,
      description: 'Electricity',
      date: findDate(clean, today),
      details: electricityDetails(electricity),
    };
  }
  if (looksLikeEmail(clean)) return emailPayment(clean, today);
  if (NOT_A_PAYMENT.test(clean)) return null;
  const type = findDirection(clean);
  const money = type && findAmount(clean);
  if (!type || !money) return null;
  return { type, ...money, description: findDescription(clean, type), date: findDate(clean, today) };
}

/** Pasted text may be one message or several separated by blank lines. */
export function splitPastedMessages(text: string, today: string): string[] {
  const parts = text.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean);
  const payments = parts.filter((part) => parsePaymentMessage(part, today));
  const whole = parsePaymentMessage(text, today);
  // One email can state the same payment twice, in the greeting and the details.
  const amounts = new Set(payments.map((part) => parsePaymentMessage(part, today)?.amount));
  if (payments.length > 1 && !(whole && amounts.size === 1)) return payments;
  // An email often spreads one payment over several paragraphs.
  if (whole) return [text.trim()];
  return payments;
}

const CATEGORY_WORDS: [RegExp, string][] = [
  [/\b(pick n pay|pnp|ok (?:mart|zimbabwe|store)|spar|tm|shoprite|checkers|woolworths|food|butcher\w*|bakers?\w*|supermarket|market|grocer\w*|choppies|kfc|nando'?s|chicken inn|pizza inn|restaurant|cafe)\b/i, 'Food'],
  [/\b(fuel|petrol|zuva|puma|total|engen|shell|sasol|bp|caltex|uber|bolt|taxi|toll|zinara|parking|bus)\b/i, 'Transport'],
  [/\b(airtime|data bundle|econet|netone|telecel|zesa|zetdc|electric\w*|water|council|vodacom|mtn|telkom|liquid|zol|telone|wifi)\b/i, 'Utilities'],
  [/\b(netflix|spotify|dstv|showmax|youtube|apple|icloud|google|subscription)\b/i, 'Subscriptions'],
  [/\b(pharmac\w*|clinic|hospital|doctor|dr|dentist|clicks|dis-?chem|medical|cimas)\b/i, 'Health'],
  [/\b(rent|landlord|mortgage|bond)\b/i, 'Housing'],
  [/\b(edgars|truworths|mr price|jet|ackermans|pep|takealot|amazon|shein)\b/i, 'Shopping'],
];

/** The category last used for the same name, else a guess from the name. */
export function suggestCategory(payment: ParsedPayment, history: Transaction[]): string {
  const name = payment.description.toLowerCase();
  const past = history.find(
    (t) => t.type === payment.type && !t.transferPairId && t.description.trim().toLowerCase() === name,
  );
  if (past) return past.category;
  if (payment.type === 'income') {
    return /\b(salary|wages|payroll)\b/i.test(name) ? 'Salary' : 'Other Income';
  }
  return CATEGORY_WORDS.find(([words]) => words.test(name))?.[1] ?? 'Other';
}

export type DuplicateReason = 'imported' | 'similar' | null;

/** Whether this payment is probably recorded already. */
export function findDuplicate(
  payment: { type: TxType; amount: number; date: string; importKey: string; ledgerId?: string },
  transactions: Transaction[],
): DuplicateReason {
  if (transactions.some((t) => t.importKey === payment.importKey)) return 'imported';
  const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86400000;
  const similar = transactions.some(
    (t) =>
      t.type === payment.type &&
      Math.abs(Number(t.amount) - payment.amount) < 0.005 &&
      (!payment.ledgerId || (t.ledgerId ?? 'default-ledger') === payment.ledgerId) &&
      Math.abs(day(t.date) - day(payment.date)) <= 1,
  );
  return similar ? 'similar' : null;
}

/**
 * One electricity top-up often brings two messages: the wallet's, and the one
 * with the token. Returns the wallet ones, so it is not added twice.
 */
export function walletCopies<
  T extends { type: TxType; amount: number; currencyCode?: string; date: string; details?: Record<string, string> },
>(found: T[]): Set<T> {
  const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86400000;
  const copies = new Set<T>();
  for (const token of found.filter((c) => c.details)) {
    const copy = found.find(
      (c) =>
        !c.details &&
        !copies.has(c) &&
        c.type === token.type &&
        Math.abs(c.amount - token.amount) < 0.005 &&
        (!c.currencyCode || !token.currencyCode || c.currencyCode === token.currencyCode) &&
        Math.abs(day(c.date) - day(token.date)) <= 1,
    );
    if (copy) copies.add(copy);
  }
  return copies;
}

/** Identifies a message without keeping its text. */
export function messageKey(text: string, receivedAt?: number): string {
  const source = `${text.replace(/\s+/g, ' ').trim()}|${receivedAt ?? ''}`;
  let a = 0x811c9dc5;
  let b = 0x1b873593;
  for (let i = 0; i < source.length; i++) {
    a = Math.imul(a ^ source.charCodeAt(i), 0x01000193);
    b = Math.imul(b ^ source.charCodeAt(i), 0x5bd1e995);
  }
  return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`;
}
