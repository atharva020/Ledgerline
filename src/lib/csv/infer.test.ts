import { describe, expect, it } from 'vitest';
import {
  FIXTURE_DEBIT_CREDIT,
  FIXTURE_EU_SEMICOLON,
  FIXTURE_TAB_NO_HEADER,
  FIXTURE_US_COMMA,
} from './fixtures.ts';
import { InferenceError, detectHeader, inferMapping } from './infer.ts';
import { parseCsvAuto } from './parse.ts';

describe('detectHeader', () => {
  it('detects a header row of labels', () => {
    expect(
      detectHeader([
        ['Date', 'Description', 'Amount'],
        ['2024-01-01', 'X', '-1.00'],
      ]),
    ).toBe(true);
  });

  it('detects the absence of a header', () => {
    expect(
      detectHeader([
        ['2024-01-01', 'COFFEE', '-3.50'],
        ['2024-01-02', 'RENT', '-1200.00'],
      ]),
    ).toBe(false);
  });
});

describe('inferMapping on fixtures', () => {
  it('maps the US comma fixture (MDY, signed amount)', () => {
    const { rows } = parseCsvAuto(FIXTURE_US_COMMA);
    const m = inferMapping(rows);
    expect(m.hasHeader).toBe(true);
    expect(m.dateColumn).toBe(0);
    expect(m.dateFormat).toBe('MDY');
    expect(m.descriptionColumn).toBe(1);
    expect(m.amount).toEqual({ kind: 'signed', column: 2 });
    expect(m.decimalStyle).toBe('dot');
  });

  it('maps the EU semicolon fixture (DMY, comma decimals)', () => {
    const { rows, delimiter } = parseCsvAuto(FIXTURE_EU_SEMICOLON);
    expect(delimiter).toBe(';');
    const m = inferMapping(rows);
    expect(m.dateFormat).toBe('DMY');
    expect(m.decimalStyle).toBe('comma');
    expect(m.amount).toEqual({ kind: 'signed', column: 2 });
  });

  it('maps the debit/credit fixture to a two-column convention', () => {
    const { rows } = parseCsvAuto(FIXTURE_DEBIT_CREDIT);
    const m = inferMapping(rows);
    expect(m.dateFormat).toBe('YMD');
    expect(m.amount).toEqual({ kind: 'debitCredit', debitColumn: 2, creditColumn: 3 });
    expect(m.descriptionColumn).toBe(1);
  });

  it('maps the headerless tab fixture', () => {
    const { rows, delimiter } = parseCsvAuto(FIXTURE_TAB_NO_HEADER);
    expect(delimiter).toBe('\t');
    const m = inferMapping(rows);
    expect(m.hasHeader).toBe(false);
    expect(m.dateColumn).toBe(0);
    expect(m.dateFormat).toBe('DMY');
    expect(m.descriptionColumn).toBe(1);
    expect(m.amount).toEqual({ kind: 'signed', column: 2 });
    expect(m.columnLabels).toEqual(['Column 1', 'Column 2', 'Column 3']);
  });

  it('throws a readable error when there is no date column', () => {
    expect(() =>
      inferMapping([
        ['a', 'b'],
        ['hello', 'world'],
        ['foo', 'bar'],
      ]),
    ).toThrow(InferenceError);
  });
});
