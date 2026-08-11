import { describe, expect, it } from 'vitest';
import { FIXTURE_DEBIT_CREDIT, FIXTURE_US_COMMA } from './csv/fixtures.ts';
import { inferMapping } from './csv/infer.ts';
import { parseCsvAuto } from './csv/parse.ts';
import {
  contentHash,
  mergeTransactions,
  normalizeDescription,
  rowsToTransactions,
  type ImportMapping,
} from './importer.ts';

function importFixture(text: string, account = 'test') {
  const { rows } = parseCsvAuto(text);
  const mapping = inferMapping(rows);
  return rowsToTransactions(rows, mapping, account);
}

describe('rowsToTransactions', () => {
  it('imports the US fixture end to end', () => {
    const { transactions, issues } = importFixture(FIXTURE_US_COMMA);
    expect(issues).toEqual([]);
    expect(transactions).toHaveLength(5);
    const payroll = transactions.find((t) => t.description.includes('PAYROLL'));
    expect(payroll).toMatchObject({ date: '2024-01-05', amount: 250000 });
    const amazon = transactions.find((t) => t.description.includes('AMAZON'));
    expect(amazon).toMatchObject({ description: 'AMAZON.COM, INC', amount: -3250 });
  });

  it('imports the debit/credit fixture with correct signs', () => {
    const { transactions, issues } = importFixture(FIXTURE_DEBIT_CREDIT);
    expect(issues).toEqual([]);
    const salary = transactions.find((t) => t.description === 'SALARY ACME');
    const water = transactions.find((t) => t.description === 'CITY WATER UTILITY');
    expect(salary?.amount).toBe(250000);
    expect(water?.amount).toBe(-6120);
  });

  it('reports unparseable rows as issues instead of dropping them silently', () => {
    const mapping: ImportMapping = {
      dateColumn: 0,
      dateFormat: 'YMD',
      descriptionColumn: 1,
      amount: { kind: 'signed', column: 2 },
      hasHeader: false,
      decimalStyle: 'dot',
    };
    const { transactions, issues } = rowsToTransactions(
      [
        ['2024-01-01', 'GOOD ROW', '-1.00'],
        ['not-a-date', 'BAD DATE', '-2.00'],
        ['2024-01-03', '', '-3.00'],
        ['2024-01-04', 'BAD AMOUNT', 'xyz'],
      ],
      mapping,
      'acct',
    );
    expect(transactions).toHaveLength(1);
    expect(issues).toHaveLength(3);
    expect(issues.map((i) => i.reason)).toEqual([
      'Unparseable date: "not-a-date"',
      'Empty description',
      'Unparseable amount: "xyz"',
    ]);
  });

  it('keeps identical same-day rows within one file distinct', () => {
    const mapping: ImportMapping = {
      dateColumn: 0,
      dateFormat: 'YMD',
      descriptionColumn: 1,
      amount: { kind: 'signed', column: 2 },
      hasHeader: false,
      decimalStyle: 'dot',
    };
    const rows = [
      ['2024-01-01', 'COFFEE', '-3.50'],
      ['2024-01-01', 'COFFEE', '-3.50'],
    ];
    const { transactions } = rowsToTransactions(rows, mapping, 'acct');
    expect(transactions).toHaveLength(2);
    expect(transactions[0]?.id).not.toBe(transactions[1]?.id);
  });
});

describe('mergeTransactions (dedupe)', () => {
  it('importing the same file twice adds zero transactions', () => {
    const first = importFixture(FIXTURE_US_COMMA).transactions;
    const second = importFixture(FIXTURE_US_COMMA).transactions;
    const initial = mergeTransactions([], first);
    expect(initial.added).toBe(5);
    const again = mergeTransactions(initial.merged, second);
    expect(again.added).toBe(0);
    expect(again.skippedDuplicates).toBe(5);
    expect(again.merged).toHaveLength(5);
  });

  it('merges overlapping exports keeping one copy of the overlap', () => {
    const full = importFixture(FIXTURE_US_COMMA).transactions;
    const firstThree = full.slice(0, 3);
    const lastThree = full.slice(2);
    const a = mergeTransactions([], firstThree);
    const b = mergeTransactions(a.merged, lastThree);
    expect(b.merged).toHaveLength(5);
    expect(b.skippedDuplicates).toBe(1);
  });

  it('sorts newest first', () => {
    const { merged } = mergeTransactions([], importFixture(FIXTURE_US_COMMA).transactions);
    const dates = merged.map((t) => t.date);
    expect(dates).toEqual([...dates].sort().reverse());
  });
});

describe('helpers', () => {
  it('normalizeDescription collapses whitespace', () => {
    expect(normalizeDescription('  FOO   BAR\t BAZ ')).toBe('FOO BAR BAZ');
  });

  it('contentHash is stable and distinguishes inputs', () => {
    expect(contentHash('abc')).toBe(contentHash('abc'));
    expect(contentHash('abc')).not.toBe(contentHash('abd'));
    expect(contentHash('abc')).toMatch(/^[0-9a-f]{16}$/);
  });
});
