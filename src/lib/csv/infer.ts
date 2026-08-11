import type { AmountConvention, ColumnMapping } from '../types.ts';
import { amountLikeness, inferDecimalStyle, parseAmount, type DecimalStyle } from './amounts.ts';
import { dateLikeness, inferDateOrder } from './dates.ts';

export class InferenceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InferenceError';
  }
}

export interface InferredMapping extends ColumnMapping {
  decimalStyle: DecimalStyle;
  /** Header labels if a header row was detected, otherwise generic names. */
  columnLabels: string[];
}

const HEADER_DATE_HINTS = /date|datum|fecha|buchung|valuta|posted/i;
const HEADER_DESC_HINTS = /desc|narrat|detail|memo|payee|merchant|beschreibung|verwendung|text/i;
const HEADER_AMOUNT_HINTS = /amount|betrag|importe|value|sum/i;
const HEADER_DEBIT_HINTS = /debit|withdraw|soll|out|paid.?out/i;
const HEADER_CREDIT_HINTS = /credit|deposit|haben|in\b|paid.?in/i;

function column(rows: string[][], index: number): string[] {
  return rows.map((r) => r[index] ?? '');
}

/** A row is a header if none of its cells parse as dates or amounts. */
export function detectHeader(rows: string[][]): boolean {
  const first = rows[0];
  if (!first || rows.length < 2) return false;
  const looksDataLike = first.some(
    (cell) => dateLikeness([cell]) === 1 || amountLikeness([cell]) === 1,
  );
  return !looksDataLike;
}

/**
 * Propose a full column mapping for parsed CSV rows. Throws InferenceError with a
 * human-readable reason when no usable mapping exists.
 */
export function inferMapping(rows: string[][]): InferredMapping {
  if (rows.length === 0) {
    throw new InferenceError('No rows to analyze');
  }
  const hasHeader = detectHeader(rows);
  const header = hasHeader ? (rows[0] ?? []) : [];
  const dataRows = hasHeader ? rows.slice(1) : rows;
  if (dataRows.length === 0) {
    throw new InferenceError('The file has a header but no data rows');
  }
  const columnCount = dataRows[0]?.length ?? 0;
  const sample = dataRows.slice(0, 50);

  const dateScores: number[] = [];
  const amountScores: number[] = [];
  for (let c = 0; c < columnCount; c += 1) {
    const values = column(sample, c);
    dateScores.push(dateLikeness(values));
    amountScores.push(amountLikeness(values));
  }

  // Date column: highest date-likeness, header hint as tiebreaker.
  const dateColumn = pickColumn(dateScores, (c) => HEADER_DATE_HINTS.test(header[c] ?? ''), 0.8);
  if (dateColumn === null) {
    throw new InferenceError('Could not find a date column');
  }
  const dateFormat = inferDateOrder(column(sample, dateColumn));
  if (!dateFormat) {
    throw new InferenceError('Could not determine the date format');
  }

  // Amount columns: candidates are amount-like and not the date column.
  // A date column can score as amount-like (e.g. "20240101"), so exclude it.
  const amountCandidates: number[] = [];
  for (let c = 0; c < columnCount; c += 1) {
    if (c === dateColumn) continue;
    if ((amountScores[c] ?? 0) >= 0.6 && (dateScores[c] ?? 0) < 0.8) {
      amountCandidates.push(c);
    }
  }
  if (amountCandidates.length === 0) {
    throw new InferenceError('Could not find an amount column');
  }

  const allAmountValues = amountCandidates.flatMap((c) => column(sample, c));
  const decimalStyle = inferDecimalStyle(allAmountValues);

  const amount = chooseAmountConvention(amountCandidates, sample, header, decimalStyle);

  // Description column: the non-date, non-amount column with the most distinct
  // textual content; header hints win outright.
  const amountCols = new Set(
    amount.kind === 'signed' ? [amount.column] : [amount.debitColumn, amount.creditColumn],
  );
  let descriptionColumn = -1;
  let bestTextScore = -1;
  for (let c = 0; c < columnCount; c += 1) {
    if (c === dateColumn || amountCols.has(c)) continue;
    const values = column(sample, c);
    const hinted = HEADER_DESC_HINTS.test(header[c] ?? '');
    const textScore = averageLength(values) + distinctRatio(values) * 20 + (hinted ? 1000 : 0);
    if (textScore > bestTextScore) {
      bestTextScore = textScore;
      descriptionColumn = c;
    }
  }
  if (descriptionColumn === -1) {
    throw new InferenceError('Could not find a description column');
  }

  const columnLabels = hasHeader
    ? header.map((h, i) => (h.trim() === '' ? `Column ${i + 1}` : h.trim()))
    : Array.from({ length: columnCount }, (_, i) => `Column ${i + 1}`);

  return {
    dateColumn,
    dateFormat,
    descriptionColumn,
    amount,
    hasHeader,
    decimalStyle,
    columnLabels,
  };
}

/**
 * Decide between a single signed column and a debit/credit pair. A pair is
 * chosen when two candidate columns are mostly mutually exclusive (one empty
 * when the other is filled) or when header names say debit/credit.
 */
function chooseAmountConvention(
  candidates: number[],
  sample: string[][],
  header: string[],
  style: DecimalStyle,
): AmountConvention {
  if (candidates.length >= 2) {
    // Header-based pairing first.
    const debitByName = candidates.find((c) => HEADER_DEBIT_HINTS.test(header[c] ?? ''));
    const creditByName = candidates.find((c) => HEADER_CREDIT_HINTS.test(header[c] ?? ''));
    if (debitByName !== undefined && creditByName !== undefined && debitByName !== creditByName) {
      return { kind: 'debitCredit', debitColumn: debitByName, creditColumn: creditByName };
    }
    // Mutual-exclusivity check across every candidate pair.
    for (let i = 0; i < candidates.length; i += 1) {
      for (let j = i + 1; j < candidates.length; j += 1) {
        const a = candidates[i] as number;
        const b = candidates[j] as number;
        let exclusive = 0;
        let bothFilled = 0;
        for (const row of sample) {
          const aFilled = (row[a] ?? '').trim() !== '';
          const bFilled = (row[b] ?? '').trim() !== '';
          if (aFilled && bFilled) bothFilled += 1;
          else if (aFilled || bFilled) exclusive += 1;
        }
        if (exclusive > 0 && bothFilled / Math.max(1, sample.length) < 0.1) {
          return { kind: 'debitCredit', debitColumn: a, creditColumn: b };
        }
      }
    }
  }
  // Single signed column: prefer one with negative values, then header hint.
  const withNegatives = candidates.find((c) =>
    sample.some((row) => (parseAmount(row[c] ?? '', style) ?? 0) < 0),
  );
  const byName = candidates.find((c) => HEADER_AMOUNT_HINTS.test(header[c] ?? ''));
  const chosen = withNegatives ?? byName ?? (candidates[0] as number);
  return { kind: 'signed', column: chosen };
}

function pickColumn(
  scores: number[],
  headerHint: (c: number) => boolean,
  threshold: number,
): number | null {
  let best: number | null = null;
  let bestScore = threshold - 1e-9;
  for (let c = 0; c < scores.length; c += 1) {
    const score = (scores[c] ?? 0) + (headerHint(c) ? 0.05 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}

function averageLength(values: string[]): number {
  if (values.length === 0) return 0;
  return values.reduce((acc, v) => acc + v.trim().length, 0) / values.length;
}

function distinctRatio(values: string[]): number {
  if (values.length === 0) return 0;
  return new Set(values.map((v) => v.trim())).size / values.length;
}
