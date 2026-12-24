export interface ElectricityMessage {
  token: string;
  meter?: string;
  units?: string;
  /** Everything paid: energy, levies, debt and tax. */
  total?: number;
  currencyCode?: string;
}

const TOKEN = /(?<!\d)(\d{4})[ -]?(\d{4})[ -]?(\d{4})[ -]?(\d{4})[ -]?(\d{4})(?![ -]?\d)/;
const METER = /\bmeter(?:[ \t]*(?:no|num|number|#))?\.?[ \t]*[:#=-]?[ \t]*(\d{6,13})\b/i;
const UNITS = /\b(?:kwh|units?)[ \t]*[:=-]?[ \t]*(\d+(?:[.,]\d+)?)|(\d+(?:\.\d+)?)[ \t]*kwh\b/i;
/** Best label first: what was handed over can be more than the bill. */
const TOTALS = [
  /\btotal(?:[ \t]*(?:amt|amount|paid|cost))?[ \t]*[:=-]?[ \t]*([a-z$]{1,3}\$?)?[ \t]*([\d,]+(?:\.\d{1,2})?)/i,
  /\b(?:amount|amt)(?:[ \t]*paid)?[ \t]*[:=-]?[ \t]*([a-z$]{1,3}\$?)?[ \t]*([\d,]+(?:\.\d{1,2})?)/i,
  /\b(?:tendered|paid)[ \t]*[:=-]?[ \t]*([a-z$]{1,3}\$?)?[ \t]*([\d,]+(?:\.\d{1,2})?)/i,
];
const CURRENCY: Record<string, string> = { zwg: 'ZWG', zig: 'ZWG', zwl: 'ZWL', usd: 'USD', us$: 'USD', $: 'USD', zar: 'ZAR', r: 'ZAR' };

/** Reads a prepaid electricity message. Null unless it has a 20-digit token and says it is about electricity. */
export function parseElectricityMessage(text: string): ElectricityMessage | null {
  const token = text.match(TOKEN);
  const meter = text.match(METER)?.[1];
  const units = text.match(UNITS);
  if (!token || !(meter || units || /\b(zesa|zetdc|eskom|electricity|prepaid)\b/i.test(text))) return null;
  // The token's own digits must not be read as anything else.
  const rest = text.replace(token[0], ' ');
  const total = TOTALS.map((pattern) => rest.match(pattern)).find(Boolean);
  const amount = total ? Number(total[2].replace(/,/g, '')) : 0;
  return {
    token: token.slice(1, 6).join(' '),
    meter,
    units: (units?.[1] ?? units?.[2])?.replace(',', '.'),
    total: amount > 0 ? amount : undefined,
    currencyCode: CURRENCY[(total?.[1] ?? '').toLowerCase()],
  };
}

/** The part that belongs in an entry's details. */
export function electricityDetails({ token, meter, units }: ElectricityMessage): Record<string, string> {
  return { ...(units ? { units } : {}), token, ...(meter ? { meter } : {}) };
}
