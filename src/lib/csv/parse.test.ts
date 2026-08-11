import { describe, expect, it } from 'vitest';
import { CsvError, parseCsv, parseCsvAuto, sniffDelimiter } from './parse.ts';

describe('parseCsv', () => {
  it('parses simple comma-separated rows', () => {
    expect(parseCsv('a,b,c\n1,2,3', ',')).toEqual([
      ['a', 'b', 'c'],
      ['1', '2', '3'],
    ]);
  });

  it('handles quoted fields with embedded delimiters and newlines', () => {
    const text = 'name,note\n"Doe, Jane","line1\nline2"';
    expect(parseCsv(text, ',')).toEqual([
      ['name', 'note'],
      ['Doe, Jane', 'line1\nline2'],
    ]);
  });

  it('handles escaped quotes inside quoted fields', () => {
    expect(parseCsv('"say ""hi""",x', ',')).toEqual([['say "hi"', 'x']]);
  });

  it('handles CRLF and skips blank lines', () => {
    expect(parseCsv('a,b\r\n\r\n1,2\r\n', ',')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('throws on unterminated quotes', () => {
    expect(() => parseCsv('"unterminated', ',')).toThrow(CsvError);
  });

  it('throws on multi-character delimiter', () => {
    expect(() => parseCsv('a,b', ',,')).toThrow(CsvError);
  });
});

describe('sniffDelimiter', () => {
  it('detects comma', () => {
    expect(sniffDelimiter('date,desc,amount\n2024-01-01,COFFEE,-3.50')).toBe(',');
  });

  it('detects semicolon even when values contain commas', () => {
    expect(sniffDelimiter('Datum;Beschreibung;Betrag\n01.02.2024;REWE MARKT;-12,34')).toBe(';');
  });

  it('detects tab', () => {
    expect(sniffDelimiter('2024-01-01\tPAYROLL\t2500.00\n2024-01-02\tRENT\t-1200.00')).toBe('\t');
  });

  it('detects pipe', () => {
    expect(sniffDelimiter('a|b|c\n1|2|3')).toBe('|');
  });

  it('throws on a single-column file', () => {
    expect(() => sniffDelimiter('just one column\nanother line')).toThrow(CsvError);
  });
});

describe('parseCsvAuto', () => {
  it('strips BOM, sniffs, and drops ragged rows', () => {
    const text = '\uFEFFdate,desc,amount\nsome preamble line\n2024-01-01,COFFEE,-3.50';
    const { delimiter, rows } = parseCsvAuto(text);
    expect(delimiter).toBe(',');
    expect(rows).toEqual([
      ['date', 'desc', 'amount'],
      ['2024-01-01', 'COFFEE', '-3.50'],
    ]);
  });

  it('throws a clear error on empty input', () => {
    expect(() => parseCsvAuto('   \n  ')).toThrow('empty');
  });
});
