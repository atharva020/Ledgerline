import { describe, expect, it } from 'vitest';
import {
  StorageError,
  clearState,
  emptyState,
  exportStateJson,
  importStateJson,
  loadState,
  saveState,
  validateState,
  type AppState,
} from './storage.ts';
import type { Transaction } from './types.ts';

const sampleTx: Transaction = {
  id: 'abc123',
  date: '2024-01-05',
  description: 'PAYROLL',
  amount: 250000,
  account: 'checking',
  category: 'Income',
  categorySource: 'rule',
};

function sampleState(): AppState {
  return {
    version: 1,
    transactions: [sampleTx],
    rules: [
      { id: 'r1', matchType: 'contains', pattern: 'payroll', category: 'Income', enabled: true },
    ],
    budgets: { Groceries: 40000 },
  };
}

describe('save/load round trip', () => {
  it('persists and restores state', () => {
    saveState(sampleState());
    expect(loadState()).toEqual(sampleState());
  });

  it('returns null when nothing is stored', () => {
    expect(loadState()).toBeNull();
  });

  it('clearState removes stored data', () => {
    saveState(sampleState());
    clearState();
    expect(loadState()).toBeNull();
  });

  it('throws StorageError on corrupted JSON instead of wiping data', () => {
    window.localStorage.setItem('ledgerline/state', '{not json');
    expect(() => loadState()).toThrow(StorageError);
  });

  it('throws StorageError on unrecognized shapes', () => {
    window.localStorage.setItem('ledgerline/state', JSON.stringify({ hello: 'world' }));
    expect(() => loadState()).toThrow(StorageError);
  });
});

describe('export/import JSON round trip', () => {
  it('round-trips losslessly', () => {
    const json = exportStateJson(sampleState());
    expect(importStateJson(json)).toEqual(sampleState());
  });

  it('rejects non-JSON with a readable error', () => {
    expect(() => importStateJson('hello')).toThrow('not valid JSON');
  });

  it('rejects JSON that is not a Ledgerline export', () => {
    expect(() => importStateJson('{"foo": 1}')).toThrow('not a Ledgerline export');
  });
});

describe('validateState', () => {
  it('drops malformed records but keeps good ones', () => {
    const state = validateState({
      version: 1,
      transactions: [sampleTx, { id: 42, bad: true }, null],
      rules: [{ id: 'r1', matchType: 'nope', pattern: 'x', category: 'C', enabled: true }],
    });
    expect(state?.transactions).toEqual([sampleTx]);
    expect(state?.rules).toEqual([]);
  });

  it('rejects future versions', () => {
    expect(validateState({ version: 99, transactions: [], rules: [] })).toBeNull();
  });

  it('rejects rules with wrong optional types', () => {
    const state = validateState({
      version: 1,
      transactions: [],
      rules: [
        {
          id: 'r1',
          matchType: 'contains',
          pattern: 'x',
          category: 'C',
          enabled: true,
          minAmount: 'not-a-number',
        },
      ],
    });
    expect(state?.rules).toEqual([]);
  });

  it('emptyState validates against itself', () => {
    expect(validateState(emptyState())).toEqual(emptyState());
  });

  it('defaults budgets when missing (pre-budgets exports) and drops bad entries', () => {
    const withoutBudgets = validateState({ version: 1, transactions: [], rules: [] });
    expect(withoutBudgets?.budgets).toEqual({});
    const withBad = validateState({
      version: 1,
      transactions: [],
      rules: [],
      budgets: { Groceries: 40000, Bad: -5, AlsoBad: 'x', '': 100 },
    });
    expect(withBad?.budgets).toEqual({ Groceries: 40000 });
  });
});
