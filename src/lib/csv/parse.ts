import type { ParsedCsv } from '../types.ts';

export class CsvError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CsvError';
  }
}

const CANDIDATE_DELIMITERS = [',', ';', '\t', '|'] as const;

/**
 * RFC 4180-style CSV parsing with a fixed delimiter. Handles quoted fields,
 * escaped quotes ("") inside quoted fields, and CR/LF/CRLF line endings.
 */
export function parseCsv(text: string, delimiter: string): string[][] {
  if (delimiter.length !== 1) {
    throw new CsvError(`Delimiter must be a single character, got ${JSON.stringify(delimiter)}`);
  }
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let i = 0;

  const pushField = () => {
    row.push(field);
    field = '';
  };
  const pushRow = () => {
    pushField();
    // Skip rows that are entirely empty (blank lines).
    if (row.length > 1 || (row[0] ?? '').trim() !== '') {
      rows.push(row);
    }
    row = [];
  };

  while (i < text.length) {
    const ch = text[i] as string;
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      field += ch;
      i += 1;
      continue;
    }
    if (ch === '"' && field === '') {
      inQuotes = true;
      i += 1;
      continue;
    }
    if (ch === delimiter) {
      pushField();
      i += 1;
      continue;
    }
    if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1;
      pushRow();
      i += 1;
      continue;
    }
    if (ch === '\n') {
      pushRow();
      i += 1;
      continue;
    }
    field += ch;
    i += 1;
  }
  if (inQuotes) {
    throw new CsvError('Unterminated quoted field at end of file');
  }
  if (field !== '' || row.length > 0) {
    pushRow();
  }
  return rows;
}

/**
 * Detect the most likely delimiter by parsing a sample with each candidate and
 * scoring: consistent column counts across rows and more than one column win.
 */
export function sniffDelimiter(text: string): string {
  const sample = text.slice(0, 20_000);
  let best: { delimiter: string; score: number } | null = null;
  for (const delimiter of CANDIDATE_DELIMITERS) {
    let rows: string[][];
    try {
      rows = parseCsv(sample, delimiter);
    } catch {
      continue;
    }
    if (rows.length === 0) continue;
    const counts = rows.map((r) => r.length);
    const modal = mode(counts);
    if (modal < 2) continue;
    const consistent = counts.filter((c) => c === modal).length / counts.length;
    const score = consistent * 100 + modal;
    if (!best || score > best.score) {
      best = { delimiter, score };
    }
  }
  if (!best) {
    throw new CsvError(
      'Could not detect a delimiter — the file does not look like a CSV with at least two columns',
    );
  }
  return best.delimiter;
}

function mode(values: number[]): number {
  const freq = new Map<number, number>();
  for (const v of values) freq.set(v, (freq.get(v) ?? 0) + 1);
  let best = 0;
  let bestCount = 0;
  for (const [v, count] of freq) {
    if (count > bestCount || (count === bestCount && v > best)) {
      best = v;
      bestCount = count;
    }
  }
  return best;
}

/** Sniff the delimiter, parse, and drop rows that don't match the modal column count. */
export function parseCsvAuto(text: string): ParsedCsv {
  const trimmed = text.replace(/^\uFEFF/, '');
  if (trimmed.trim() === '') {
    throw new CsvError('The file is empty');
  }
  const delimiter = sniffDelimiter(trimmed);
  const allRows = parseCsv(trimmed, delimiter);
  const modal = mode(allRows.map((r) => r.length));
  const rows = allRows.filter((r) => r.length === modal);
  if (rows.length === 0) {
    throw new CsvError('No data rows found');
  }
  return { delimiter, rows };
}
