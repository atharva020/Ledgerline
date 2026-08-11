import { describe, expect, it } from 'vitest';
import { transactionsToCsv } from './exportCsv.ts';
import { parseCsv } from './csv/parse.ts';
import type { Transaction } from './types.ts';

const txs: Transaction[] = [
  {
    id: 'a',
    date: '2024-01-20',
    description: 'AMAZON.COM, INC "MKTP"',
    amount: -3250,
    account: 'checking',
    category: 'Shopping',
    categorySource: 'rule',
  },
  {
    id: 'b',
    date: '2024-01-05',
    description: 'PAYROLL',
    amount: 250000,
    account: 'checking',
    category: null,
    categorySource: null,
  },
];

describe('transactionsToCsv', () => {
  it('quotes fields with delimiters and quotes, formats cents as units', () => {
    const csv = transactionsToCsv(txs);
    expect(csv).toContain('"AMAZON.COM, INC ""MKTP""",-32.50,Shopping');
    expect(csv).toContain('PAYROLL,2500.00,Uncategorized');
  });

  it('round-trips through the CSV parser', () => {
    const rows = parseCsv(transactionsToCsv(txs), ',');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toEqual(['date', 'description', 'amount', 'category', 'account']);
    expect(rows[1]).toEqual([
      '2024-01-20',
      'AMAZON.COM, INC "MKTP"',
      '-32.50',
      'Shopping',
      'checking',
    ]);
  });
});
