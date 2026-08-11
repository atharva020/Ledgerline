import { describe, expect, it } from 'vitest';
import { amountLikeness, inferDecimalStyle, parseAmount } from './amounts.ts';

describe('parseAmount (dot style)', () => {
  it('parses plain decimals to cents', () => {
    expect(parseAmount('12.34', 'dot')).toBe(1234);
    expect(parseAmount('-12.34', 'dot')).toBe(-1234);
    expect(parseAmount('0.05', 'dot')).toBe(5);
  });

  it('parses US thousands groups', () => {
    expect(parseAmount('1,234.56', 'dot')).toBe(123456);
    expect(parseAmount('12,345,678.90', 'dot')).toBe(1234567890);
  });

  it('handles currency symbols and codes', () => {
    expect(parseAmount('$12.34', 'dot')).toBe(1234);
    expect(parseAmount('₹1,234.00', 'dot')).toBe(123400);
    expect(parseAmount('12.34 USD', 'dot')).toBe(1234);
  });

  it('handles negative conventions: parens, trailing minus, DR suffix', () => {
    expect(parseAmount('(45.00)', 'dot')).toBe(-4500);
    expect(parseAmount('45.00-', 'dot')).toBe(-4500);
    expect(parseAmount('45.00 DR', 'dot')).toBe(-4500);
    expect(parseAmount('45.00 CR', 'dot')).toBe(4500);
  });

  it('parses integers without decimals', () => {
    expect(parseAmount('1200', 'dot')).toBe(120000);
  });

  it('returns null for non-amounts', () => {
    expect(parseAmount('COFFEE', 'dot')).toBeNull();
    expect(parseAmount('', 'dot')).toBeNull();
    expect(parseAmount('12.34.56', 'dot')).toBeNull();
  });
});

describe('parseAmount (comma style)', () => {
  it('parses EU decimals', () => {
    expect(parseAmount('12,34', 'comma')).toBe(1234);
    expect(parseAmount('-1.234,56', 'comma')).toBe(-123456);
    expect(parseAmount('€1.234,56', 'comma')).toBe(123456);
  });
});

describe('inferDecimalStyle', () => {
  it('infers dot from US amounts', () => {
    expect(inferDecimalStyle(['1,234.56', '-12.00', '3.99'])).toBe('dot');
  });

  it('infers comma from EU amounts', () => {
    expect(inferDecimalStyle(['1.234,56', '-12,00', '3,99'])).toBe('comma');
  });

  it('treats bare thousands groups like 1,234 as dot style', () => {
    expect(inferDecimalStyle(['1,234', '5,678', '12,345'])).toBe('dot');
  });
});

describe('amountLikeness', () => {
  it('is 1 for a clean amount column', () => {
    expect(amountLikeness(['-3.50', '2500.00', '(12.00)'])).toBe(1);
  });

  it('is low for text columns', () => {
    expect(amountLikeness(['COFFEE SHOP', 'PAYROLL'])).toBe(0);
  });
});
