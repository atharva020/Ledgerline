import { describe, expect, it } from 'vitest';
import { dateLikeness, inferDateOrder, parseDate } from './dates.ts';

describe('parseDate', () => {
  it('parses ISO dates', () => {
    expect(parseDate('2024-03-15', 'YMD')).toBe('2024-03-15');
  });

  it('parses DMY with dots (German style)', () => {
    expect(parseDate('15.03.2024', 'DMY')).toBe('2024-03-15');
  });

  it('parses MDY with slashes (US style)', () => {
    expect(parseDate('03/15/2024', 'MDY')).toBe('2024-03-15');
  });

  it('parses two-digit years with a 1970 pivot', () => {
    expect(parseDate('15/03/24', 'DMY')).toBe('2024-03-15');
    expect(parseDate('15/03/95', 'DMY')).toBe('1995-03-15');
  });

  it('parses textual months in several shapes', () => {
    expect(parseDate('15 Jan 2024', 'DMY')).toBe('2024-01-15');
    expect(parseDate('Jan 15, 2024', 'MDY')).toBe('2024-01-15');
    expect(parseDate('15-Mar-2024', 'DMY')).toBe('2024-03-15');
  });

  it('rejects invalid calendar dates', () => {
    expect(parseDate('31/02/2024', 'DMY')).toBeNull();
    expect(parseDate('2024-13-01', 'YMD')).toBeNull();
    expect(parseDate('not a date', 'DMY')).toBeNull();
  });
});

describe('inferDateOrder', () => {
  it('identifies YMD from ISO samples', () => {
    expect(inferDateOrder(['2024-01-05', '2024-02-10'])).toBe('YMD');
  });

  it('identifies DMY when a day exceeds 12', () => {
    expect(inferDateOrder(['05/01/2024', '25/01/2024'])).toBe('DMY');
  });

  it('identifies MDY when the second part exceeds 12', () => {
    expect(inferDateOrder(['01/25/2024', '02/05/2024'])).toBe('MDY');
  });

  it('prefers DMY when fully ambiguous', () => {
    expect(inferDateOrder(['01/02/2024', '03/04/2024'])).toBe('DMY');
  });

  it('returns null for garbage', () => {
    expect(inferDateOrder(['hello', 'world'])).toBeNull();
  });
});

describe('dateLikeness', () => {
  it('is 1 for a clean date column', () => {
    expect(dateLikeness(['2024-01-01', '2024-01-02'])).toBe(1);
  });

  it('is 0 for descriptions', () => {
    expect(dateLikeness(['COFFEE SHOP', 'PAYROLL ACME'])).toBe(0);
  });
});
