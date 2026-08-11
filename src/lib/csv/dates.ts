import type { DateOrder } from '../types.ts';

const MONTH_NAMES: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

interface DateParts {
  a: number;
  b: number;
  c: number;
  /** True when the middle part was a textual month (e.g. "Jan"). */
  textualMonth: boolean;
}

/** Split a raw date string into three numeric parts, resolving textual months. */
function splitDate(raw: string): DateParts | null {
  const s = raw.trim();
  // Textual month: "15 Jan 2024", "Jan 15, 2024", "15-Jan-2024"
  const textual = s.match(/^(\d{1,4})[\s\-/.]*([A-Za-z]{3,})[\s\-/.,]*(\d{1,4})$/);
  if (textual) {
    const month = MONTH_NAMES[(textual[2] as string).slice(0, 3).toLowerCase()];
    if (month === undefined) return null;
    return {
      a: Number(textual[1]),
      b: month,
      c: Number(textual[3]),
      textualMonth: true,
    };
  }
  const textualFirst = s.match(/^([A-Za-z]{3,})[\s\-/.]*(\d{1,2})[\s\-/.,]*(\d{2,4})$/);
  if (textualFirst) {
    const month = MONTH_NAMES[(textualFirst[1] as string).slice(0, 3).toLowerCase()];
    if (month === undefined) return null;
    // Normalize to (day, month, year) order for downstream logic.
    return {
      a: Number(textualFirst[2]),
      b: month,
      c: Number(textualFirst[3]),
      textualMonth: true,
    };
  }
  const numeric = s.match(/^(\d{1,4})[-/.](\d{1,2})[-/.](\d{1,4})$/);
  if (!numeric) return null;
  return {
    a: Number(numeric[1]),
    b: Number(numeric[2]),
    c: Number(numeric[3]),
    textualMonth: false,
  };
}

function isValidYmd(year: number, month: number, day: number): boolean {
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

function expandYear(y: number): number {
  if (y >= 100) return y;
  return y >= 70 ? 1900 + y : 2000 + y;
}

/** Try to interpret parts under a given order; return ISO string or null. */
export function partsToIso(parts: DateParts, order: DateOrder): string | null {
  let year: number;
  let month: number;
  let day: number;
  if (parts.textualMonth) {
    // Textual months are unambiguous: (a=day, b=month, c=year) unless a looks like a year.
    if (parts.a > 31) {
      year = parts.a;
      day = parts.c;
    } else {
      day = parts.a;
      year = expandYear(parts.c);
    }
    month = parts.b;
  } else if (order === 'YMD') {
    year = expandYear(parts.a);
    month = parts.b;
    day = parts.c;
  } else if (order === 'DMY') {
    day = parts.a;
    month = parts.b;
    year = expandYear(parts.c);
  } else {
    month = parts.a;
    day = parts.b;
    year = expandYear(parts.c);
  }
  if (!isValidYmd(year, month, day)) return null;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Infer the date order from a sample of values in one column. Prefers the order
 * under which every sample is a valid date; ties broken by evidence (a day > 12
 * disambiguates DMY vs MDY) and finally by DMY < MDY preference for YMD.
 */
export function inferDateOrder(samples: string[]): DateOrder | null {
  const parts = samples.map(splitDate).filter((p): p is DateParts => p !== null);
  if (parts.length === 0) return null;

  const orders: DateOrder[] = ['YMD', 'DMY', 'MDY'];
  const valid = orders.filter((order) => parts.every((p) => partsToIso(p, order) !== null));
  if (valid.length === 0) return null;
  if (valid.length === 1) return valid[0] as DateOrder;

  // YMD is structurally distinctive (4-digit first part); if it validates and the
  // first part is > 31 anywhere, it's YMD.
  if (valid.includes('YMD') && parts.some((p) => p.a > 31)) return 'YMD';

  // Disambiguate DMY vs MDY: a first part > 12 must be a day (DMY); a second
  // part > 12 must be a day (MDY).
  if (valid.includes('DMY') && parts.some((p) => p.a > 12)) return 'DMY';
  if (valid.includes('MDY') && parts.some((p) => p.b > 12)) return 'MDY';

  // Still ambiguous (e.g. 01/02/2024). Prefer DMY over MDY over YMD: most CSV
  // exports outside the US are DMY, and the user can override in the mapping UI.
  for (const preference of ['DMY', 'MDY', 'YMD'] as const) {
    if (valid.includes(preference)) return preference;
  }
  return null;
}

/** Parse a single date string under a known order. Returns ISO or null. */
export function parseDate(raw: string, order: DateOrder): string | null {
  const parts = splitDate(raw);
  if (!parts) return null;
  return partsToIso(parts, order);
}

/** Fraction of sample values that look like dates under the best order (0..1). */
export function dateLikeness(samples: string[]): number {
  const nonEmpty = samples.filter((s) => s.trim() !== '');
  if (nonEmpty.length === 0) return 0;
  const order = inferDateOrder(nonEmpty);
  if (!order) return 0;
  const ok = nonEmpty.filter((s) => parseDate(s, order) !== null).length;
  return ok / nonEmpty.length;
}
