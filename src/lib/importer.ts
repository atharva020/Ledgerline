import { parseAmount, type DecimalStyle } from './csv/amounts.ts';
import { parseDate } from './csv/dates.ts';
import type { ColumnMapping, Transaction } from './types.ts';

export interface ImportMapping extends ColumnMapping {
  decimalStyle: DecimalStyle;
}

export interface RowIssue {
  rowIndex: number;
  reason: string;
}

export interface ImportResult {
  transactions: Transaction[];
  issues: RowIssue[];
}

/** Collapse whitespace and case so cosmetic differences don't break dedupe. */
export function normalizeDescription(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

/**
 * FNV-1a 64-bit over the content string, hex-encoded. Not cryptographic — just a
 * stable, collision-unlikely content key for dedupe.
 */
export function contentHash(input: string): string {
  let h = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  for (let i = 0; i < input.length; i += 1) {
    h ^= BigInt(input.charCodeAt(i));
    h = (h * prime) & 0xffffffffffffffffn;
  }
  return h.toString(16).padStart(16, '0');
}

/**
 * Convert parsed CSV rows into normalized transactions under a mapping.
 * Rows that can't be converted are reported as issues, never silently dropped.
 *
 * Duplicate rows *within one file* (same date, amount, description — e.g. two
 * identical coffees in one day) get an occurrence counter folded into the hash,
 * so both are kept, while re-importing the same file still produces identical
 * IDs and thus dedupes to nothing.
 */
export function rowsToTransactions(
  rows: string[][],
  mapping: ImportMapping,
  account: string,
): ImportResult {
  const dataRows = mapping.hasHeader ? rows.slice(1) : rows;
  const startIndex = mapping.hasHeader ? 1 : 0;
  const transactions: Transaction[] = [];
  const issues: RowIssue[] = [];
  const occurrenceCounter = new Map<string, number>();

  dataRows.forEach((row, i) => {
    const rowIndex = startIndex + i;
    const rawDate = row[mapping.dateColumn] ?? '';
    const date = parseDate(rawDate, mapping.dateFormat);
    if (!date) {
      issues.push({ rowIndex, reason: `Unparseable date: "${rawDate}"` });
      return;
    }
    const description = normalizeDescription(row[mapping.descriptionColumn] ?? '');
    if (description === '') {
      issues.push({ rowIndex, reason: 'Empty description' });
      return;
    }

    let amount: number | null;
    if (mapping.amount.kind === 'signed') {
      const raw = row[mapping.amount.column] ?? '';
      amount = parseAmount(raw, mapping.decimalStyle);
      if (amount === null) {
        issues.push({ rowIndex, reason: `Unparseable amount: "${raw}"` });
        return;
      }
    } else {
      const debitRaw = (row[mapping.amount.debitColumn] ?? '').trim();
      const creditRaw = (row[mapping.amount.creditColumn] ?? '').trim();
      const debit = debitRaw === '' ? null : parseAmount(debitRaw, mapping.decimalStyle);
      const credit = creditRaw === '' ? null : parseAmount(creditRaw, mapping.decimalStyle);
      if (debit === null && credit === null) {
        issues.push({ rowIndex, reason: 'Neither debit nor credit has a value' });
        return;
      }
      // Debit columns are conventionally unsigned; force money-out negative.
      amount = credit !== null && credit !== 0 ? Math.abs(credit) : -Math.abs(debit ?? 0);
    }

    const key = `${date}|${amount}|${description.toLowerCase()}`;
    const occurrence = occurrenceCounter.get(key) ?? 0;
    occurrenceCounter.set(key, occurrence + 1);

    transactions.push({
      id: contentHash(`${key}|${occurrence}`),
      date,
      description,
      amount,
      account,
      category: null,
      categorySource: null,
    });
  });

  return { transactions, issues };
}

export interface MergeResult {
  merged: Transaction[];
  added: number;
  skippedDuplicates: number;
}

/** Merge new transactions into an existing set, dropping ID collisions. */
export function mergeTransactions(
  existing: Transaction[],
  incoming: Transaction[],
): MergeResult {
  const known = new Set(existing.map((t) => t.id));
  const merged = [...existing];
  let added = 0;
  let skippedDuplicates = 0;
  for (const t of incoming) {
    if (known.has(t.id)) {
      skippedDuplicates += 1;
      continue;
    }
    known.add(t.id);
    merged.push(t);
    added += 1;
  }
  merged.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.id.localeCompare(b.id)));
  return { merged, added, skippedDuplicates };
}
