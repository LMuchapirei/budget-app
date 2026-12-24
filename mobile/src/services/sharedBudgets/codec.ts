import { Inflate, deflateSync, strFromU8, strToU8 } from 'fflate';
import type { SharedBudgetCore, SharedEntry, SharedMember } from '../../types';
import { REPORTING_CURRENCY_OPTIONS } from '../../utils/currency';
import { LIMITS, cleanText } from './model';

/** Bump the number when the format changes in a way older apps can't read. */
const FAMILY = 'BGT';
const VERSION = 1;
const FRAME_CHARS = 440;
const MAX_FRAMES = 200;
const MAX_JSON_BYTES = 1024 * 1024;

export class ShareCodeError extends Error {}

const DAMAGED = 'That update is damaged. Ask them to share it again.';
const OTHER_VERSION =
  'This update is from a different version of the app. Update both phones and try again.';

// --- text encoding ---------------------------------------------------------

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function toBase64Url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const left = bytes.length - i;
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += ALPHABET[n >> 18] + ALPHABET[(n >> 12) & 63];
    if (left > 1) out += ALPHABET[(n >> 6) & 63];
    if (left > 2) out += ALPHABET[n & 63];
  }
  return out;
}

export function fromBase64Url(text: string): Uint8Array {
  const out = new Uint8Array(Math.floor((text.length * 3) / 4));
  let buffer = 0;
  let bits = 0;
  let at = 0;
  for (const char of text) {
    const value = ALPHABET.indexOf(char);
    if (value < 0) throw new ShareCodeError(DAMAGED);
    buffer = ((buffer << 6) | value) & 0xffff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[at++] = (buffer >> bits) & 0xff;
    }
  }
  return out;
}

function checksum(text: string): string {
  let crc = ~0;
  for (let i = 0; i < text.length; i++) {
    crc ^= text.charCodeAt(i);
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (~crc >>> 0).toString(16).padStart(8, '0');
}

/** Inflate with a hard size limit, so a hostile code can't exhaust memory. */
function inflateLimited(bytes: Uint8Array): Uint8Array {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const stream = new Inflate((chunk) => {
    size += chunk.length;
    if (size > MAX_JSON_BYTES) throw new ShareCodeError(DAMAGED);
    chunks.push(chunk);
  });
  const step = 512;
  for (let i = 0; i < bytes.length; i += step) {
    stream.push(bytes.subarray(i, i + step), i + step >= bytes.length);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

// --- payload ---------------------------------------------------------------

type WireEntry = [day: number, cents: number, currency: number, note?: string];
type WireMonth = [month: string, entries: WireEntry[]];
type WireMember = [id: string, name: string, revision: number, months: WireMonth[]];

const cents = (amount: number) => Math.round(amount * 100);

function serialize(shared: SharedBudgetCore): string {
  const currencies: string[] = [];
  const indexOf = (code: string) => {
    const found = currencies.indexOf(code);
    return found >= 0 ? found : currencies.push(code) - 1;
  };
  const budgetCurrency = indexOf(shared.currencyCode);
  const members = shared.members.map((m): WireMember => [
    m.id,
    m.name,
    m.revision,
    Object.entries(m.months).map(([month, entries]): WireMonth => [
      month,
      entries.map((e): WireEntry => {
        const base: WireEntry = [e.day, cents(e.amount), indexOf(e.currencyCode)];
        if (e.note) base.push(e.note);
        return base;
      }),
    ]),
  ]);
  return JSON.stringify([
    shared.id,
    shared.ownerId,
    shared.revision,
    shared.name,
    cents(shared.cap),
    budgetCurrency,
    shared.removedMembers.map((m) => [m.id, m.name]),
    members,
    currencies,
  ]);
}

function check(ok: boolean): asserts ok {
  if (!ok) throw new ShareCodeError(DAMAGED);
}

function list(value: unknown, max: number): unknown[] {
  check(Array.isArray(value) && value.length <= max);
  return value;
}

function id(value: unknown): string {
  check(typeof value === 'string' && /^[A-Za-z0-9_-]{16}$/.test(value));
  return value;
}

function text(value: unknown, maxLength: number): string {
  check(typeof value === 'string');
  const clean = cleanText(value, maxLength);
  check(clean.length > 0);
  return clean;
}

function integer(value: unknown, min: number, max: number): number {
  check(typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max);
  return value;
}

/** Everything in a scanned code is untrusted, so every field is checked. */
function parse(json: string): SharedBudgetCore {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new ShareCodeError(DAMAGED);
  }
  const root = list(raw, 9);
  check(root.length === 9);

  const currencies = list(root[8], REPORTING_CURRENCY_OPTIONS.length).map((code) => {
    if (!REPORTING_CURRENCY_OPTIONS.some((option) => option.code === code)) {
      throw new ShareCodeError(
        'This budget uses a currency your app does not support. Update the app and try again.',
      );
    }
    return code as string;
  });
  const currencyAt = (value: unknown) =>
    currencies[integer(value, 0, currencies.length - 1)];
  const maxCents = LIMITS.amount * 100;

  const member = (value: unknown): SharedMember => {
    const [memberId, name, revision, rawMonths] = list(value, 4);
    const months: SharedMember['months'] = {};
    for (const item of list(rawMonths, 4)) {
      const [month, rawEntries] = list(item, 2);
      check(typeof month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(month));
      months[month] = list(rawEntries, LIMITS.acceptedEntries).map((entry): SharedEntry => {
        const [day, amount, currency, note] = list(entry, 4);
        const parsed: SharedEntry = {
          day: integer(day, 1, 31),
          amount: integer(amount, 1, maxCents) / 100,
          currencyCode: currencyAt(currency),
        };
        if (note !== undefined) parsed.note = text(note, LIMITS.noteLength);
        return parsed;
      });
    }
    return {
      id: id(memberId),
      name: text(name, LIMITS.nameLength),
      revision: integer(revision, 0, Number.MAX_SAFE_INTEGER - 1),
      months,
    };
  };

  const members = list(root[7], LIMITS.members).map(member);
  check(new Set(members.map((m) => m.id)).size === members.length);

  return {
    id: id(root[0]),
    ownerId: id(root[1]),
    revision: integer(root[2], 0, Number.MAX_SAFE_INTEGER - 1),
    name: text(root[3], LIMITS.nameLength),
    cap: integer(root[4], 1, maxCents) / 100,
    currencyCode: currencyAt(root[5]),
    removedMembers: list(root[6], LIMITS.removedMembers).map((value) => {
      const [memberId, name] = list(value, 2);
      return { id: id(memberId), name: text(name, LIMITS.nameLength) };
    }),
    members,
  };
}

// --- frames ----------------------------------------------------------------

function pack(shared: SharedBudgetCore): string {
  return toBase64Url(deflateSync(strToU8(serialize(shared)), { level: 9 }));
}

function unpack(version: string, sum: string, body: string): SharedBudgetCore {
  if (Number(version) !== VERSION) throw new ShareCodeError(OTHER_VERSION);
  if (checksum(body) !== sum) throw new ShareCodeError(DAMAGED);
  let json: string;
  try {
    json = strFromU8(inflateLimited(fromBase64Url(body)));
  } catch {
    throw new ShareCodeError(DAMAGED);
  }
  return parse(json);
}

const FILE_TYPE = 'the-budget-shared-update';

/** The same data as the QR codes, as one small file to send in a message. */
export function encodeFile(shared: SharedBudgetCore): string {
  const body = pack(shared);
  return JSON.stringify({ type: FILE_TYPE, version: VERSION, checksum: checksum(body), data: body });
}

export function decodeFile(content: string): SharedBudgetCore {
  let file: Record<string, unknown> | null;
  try {
    file = JSON.parse(content);
  } catch {
    file = null;
  }
  if (
    file?.type !== FILE_TYPE ||
    typeof file.checksum !== 'string' ||
    typeof file.data !== 'string'
  ) {
    throw new ShareCodeError(
      file?.data && file.schemaVersion && file.app
        ? 'That is a full backup. Restore it in Settings, under Data.'
        : 'That file is not a shared budget update.',
    );
  }
  return unpack(String(file.version), file.checksum, file.data);
}

/** Split a shared budget into the text of one or more QR codes. */
export function encodeFrames(shared: SharedBudgetCore): string[] {
  const body = pack(shared);
  const total = Math.ceil(body.length / FRAME_CHARS);
  if (total > MAX_FRAMES) {
    throw new ShareCodeError('This budget has too much activity to fit in QR codes.');
  }
  const prefix = `${FAMILY}${VERSION}:${checksum(body)}`;
  return Array.from(
    { length: total },
    (_, i) =>
      `${prefix}:${i + 1}:${total}:${body.slice(i * FRAME_CHARS, (i + 1) * FRAME_CHARS)}`,
  );
}

export type ScanStep =
  | { kind: 'ignored' }
  | { kind: 'progress'; have: number; total: number }
  | { kind: 'done'; shared: SharedBudgetCore };

/**
 * Collects codes in any order. The checksum identifies the set, so codes from
 * someone else's phone restart the collection and never mix with it.
 */
export class FrameCollector {
  private key = '';
  private frames = new Map<number, string>();

  reset() {
    this.key = '';
    this.frames.clear();
  }

  /** Throws ShareCodeError if the code is ours but can't be used. */
  add(scanned: string): ScanStep {
    const match = /^BGT(\d{1,4}):([0-9a-f]{8}):(\d{1,3}):(\d{1,3}):([A-Za-z0-9_-]+)$/.exec(scanned);
    if (!match) return { kind: 'ignored' };
    if (Number(match[1]) !== VERSION) {
      throw new ShareCodeError(OTHER_VERSION);
    }
    const [, , sum, rawIndex, rawTotal, chunk] = match;
    const index = Number(rawIndex);
    const total = Number(rawTotal);
    if (total < 1 || total > MAX_FRAMES || index < 1 || index > total || chunk.length > FRAME_CHARS) {
      return { kind: 'ignored' };
    }

    const key = `${sum}:${total}`;
    if (key !== this.key) {
      this.key = key;
      this.frames.clear();
    }
    this.frames.set(index, chunk);
    if (this.frames.size < total) {
      return { kind: 'progress', have: this.frames.size, total };
    }

    const body = Array.from({ length: total }, (_, i) => this.frames.get(i + 1)).join('');
    this.reset();
    return { kind: 'done', shared: unpack(match[1], sum, body) };
  }
}
