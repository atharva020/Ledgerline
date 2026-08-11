import { describe, expect, it } from 'vitest';
import {
  categoryBreakdown,
  categorySpendingByMonth,
  formatCents,
  formatMonth,
  knownCategories,
  knownMonths,
  merchantName,
  monthlyTotals,
  topMerchants,
} from './aggregate.ts';
import type { Transaction } from './types.ts';

function tx(date: string, amount: number, description: string, category: string | null = null) {
  return {
    id: `${date}-${amount}-${description}`,
    date,
    description,
    amount,
    account: 'test',
    category,
    categorySource: category ? ('manual' as const) : null,
  } satisfies Transaction;
}

const sample: Transaction[] = [
  tx('2024-01-05', 250000, 'PAYROLL', 'Income'),
  tx('2024-01-08', -8431, 'TRADER JOES #512', 'Groceries'),
  tx('2024-01-15', -8999, 'COMCAST', 'Utilities'),
  tx('2024-01-20', -3250, 'AMAZON.COM'),
  tx('2024-02-05', 250000, 'PAYROLL', 'Income'),
  tx('2024-02-10', -12000, 'TRADER JOES #512', 'Groceries'),
];

describe('monthlyTotals', () => {
  it('sums income and spending per month, ascending', () => {
    expect(monthlyTotals(sample)).toEqual([
      { month: '2024-01', income: 250000, spending: 20680, net: 229320 },
      { month: '2024-02', income: 250000, spending: 12000, net: 238000 },
    ]);
  });

  it('is empty for no transactions', () => {
    expect(monthlyTotals([])).toEqual([]);
  });
});

describe('categoryBreakdown', () => {
  it('groups spending by category, uncategorized bucketed, income excluded', () => {
    expect(categoryBreakdown(sample)).toEqual([
      { category: 'Groceries', spending: 20431, count: 2 },
      { category: 'Utilities', spending: 8999, count: 1 },
      { category: 'Uncategorized', spending: 3250, count: 1 },
    ]);
  });
});

describe('topMerchants', () => {
  it('aggregates by cleaned merchant name, largest first', () => {
    const result = topMerchants(sample);
    expect(result[0]).toEqual({ merchant: 'TRADER JOES', spending: 20431, count: 2 });
  });

  it('respects the limit', () => {
    expect(topMerchants(sample, 1)).toHaveLength(1);
  });
});

describe('merchantName', () => {
  it('strips store numbers and reference codes', () => {
    expect(merchantName('TRADER JOES #512')).toBe('TRADER JOES');
    expect(merchantName('SHELL OIL 5711')).toBe('SHELL OIL');
    expect(merchantName('PAYROLL')).toBe('PAYROLL');
  });

  it('never returns an empty name', () => {
    expect(merchantName('12345')).toBe('12345');
  });
});

describe('knownCategories / knownMonths', () => {
  it('unions transaction and rule categories, sorted', () => {
    expect(knownCategories(sample, ['Transport', 'Groceries'])).toEqual([
      'Groceries',
      'Income',
      'Transport',
      'Utilities',
    ]);
  });

  it('lists months newest first', () => {
    expect(knownMonths(sample)).toEqual(['2024-02', '2024-01']);
  });
});

describe('categorySpendingByMonth', () => {
  it('returns per-month spending aligned with the months list', () => {
    expect(categorySpendingByMonth(sample, 'Groceries', ['2024-01', '2024-02'])).toEqual([
      8431, 12000,
    ]);
  });

  it('buckets uncategorized spending under Uncategorized', () => {
    expect(categorySpendingByMonth(sample, 'Uncategorized', ['2024-01', '2024-02'])).toEqual([
      3250, 0,
    ]);
  });

  it('is zero-filled for months with no activity', () => {
    expect(categorySpendingByMonth(sample, 'Groceries', ['2023-12'])).toEqual([0]);
  });
});

describe('formatting', () => {
  it('formats cents with grouping', () => {
    expect(formatCents(123456)).toBe('1,234.56');
    expect(formatCents(-50)).toBe('-0.50');
    expect(formatCents(0)).toBe('0.00');
  });

  it('formats months', () => {
    expect(formatMonth('2024-03')).toBe('Mar 2024');
    expect(formatMonth('garbage')).toBe('garbage');
  });
});
