import { describe, expect, it } from 'vitest';
import { findTransferCandidates } from './transfers.ts';
import type { Transaction } from './types.ts';

let counter = 0;
function tx(date: string, amount: number, account: string, category: string | null = null) {
  counter += 1;
  return {
    id: `t${counter}`,
    date,
    description: 'TRANSFER-ISH',
    amount,
    account,
    category,
    categorySource: category ? ('manual' as const) : null,
  } satisfies Transaction;
}

describe('findTransferCandidates', () => {
  it('pairs equal-and-opposite amounts on different accounts within the window', () => {
    const out = tx('2024-01-10', -50000, 'checking');
    const inn = tx('2024-01-11', 50000, 'savings');
    expect(findTransferCandidates([out, inn]).sort()).toEqual([out.id, inn.id].sort());
  });

  it('ignores pairs on the same account', () => {
    const a = tx('2024-01-10', -50000, 'checking');
    const b = tx('2024-01-11', 50000, 'checking');
    expect(findTransferCandidates([a, b])).toEqual([]);
  });

  it('ignores pairs too far apart in time', () => {
    const a = tx('2024-01-01', -50000, 'checking');
    const b = tx('2024-01-20', 50000, 'savings');
    expect(findTransferCandidates([a, b])).toEqual([]);
  });

  it('skips transactions already categorized as Transfers', () => {
    const a = tx('2024-01-10', -50000, 'checking', 'Transfers');
    const b = tx('2024-01-11', 50000, 'savings', 'Transfers');
    expect(findTransferCandidates([a, b])).toEqual([]);
  });

  it('pairs greedily so each transaction joins at most one pair', () => {
    const out1 = tx('2024-01-10', -50000, 'checking');
    const out2 = tx('2024-01-10', -50000, 'checking');
    const inn = tx('2024-01-11', 50000, 'savings');
    const result = findTransferCandidates([out1, out2, inn]);
    expect(result).toHaveLength(2);
    expect(result).toContain(inn.id);
  });

  it('does not pair mismatched amounts or zero amounts', () => {
    const a = tx('2024-01-10', -50000, 'checking');
    const b = tx('2024-01-11', 49900, 'savings');
    const z1 = tx('2024-01-10', 0, 'checking');
    const z2 = tx('2024-01-10', 0, 'savings');
    expect(findTransferCandidates([a, b, z1, z2])).toEqual([]);
  });
});
