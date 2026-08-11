import type { Rule, Transaction } from './types.ts';

const KEY = 'ledgerline/state';
const CURRENT_VERSION = 1;

export interface AppState {
  version: number;
  transactions: Transaction[];
  rules: Rule[];
  /** Monthly spending targets per category, in cents (positive numbers). */
  budgets: Record<string, number>;
}

export class StorageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StorageError';
  }
}

export function emptyState(): AppState {
  return { version: CURRENT_VERSION, transactions: [], rules: [], budgets: {} };
}

/**
 * Load persisted state. Returns null when nothing is stored; throws
 * StorageError when stored data exists but is unusable (so callers can tell
 * the user instead of silently wiping their data).
 */
export function loadState(): AppState | null {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    // localStorage unavailable (private mode restrictions etc.)
    return null;
  }
  if (raw === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new StorageError('Stored data is corrupted (not valid JSON)');
  }
  const validated = validateState(parsed);
  if (validated === null) {
    throw new StorageError('Stored data has an unrecognized shape');
  }
  return validated;
}

export function saveState(state: AppState): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    throw new StorageError(
      `Could not save: ${e instanceof Error ? e.message : 'storage unavailable'}. ` +
        'Your browser storage may be full — export your data as a backup.',
    );
  }
}

export function clearState(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing to do: if storage is unavailable there is nothing to clear.
  }
}

/** Serialize state for user-facing JSON export. */
export function exportStateJson(state: AppState): string {
  return JSON.stringify(state, null, 2);
}

/** Parse a user-provided JSON export. Throws StorageError with a readable reason. */
export function importStateJson(json: string): AppState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new StorageError('That file is not valid JSON');
  }
  const validated = validateState(parsed);
  if (validated === null) {
    throw new StorageError('That file is not a Ledgerline export');
  }
  return validated;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function validateTransaction(v: unknown): Transaction | null {
  if (!isRecord(v)) return null;
  const { id, date, description, amount, account, category, categorySource } = v;
  if (typeof id !== 'string' || id === '') return null;
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  if (typeof description !== 'string') return null;
  if (typeof amount !== 'number' || !Number.isInteger(amount)) return null;
  if (typeof account !== 'string') return null;
  if (category !== null && typeof category !== 'string') return null;
  if (categorySource !== null && categorySource !== 'rule' && categorySource !== 'manual') {
    return null;
  }
  return { id, date, description, amount, account, category, categorySource };
}

function validateRule(v: unknown): Rule | null {
  if (!isRecord(v)) return null;
  const { id, matchType, pattern, category, enabled, minAmount, maxAmount } = v;
  if (typeof id !== 'string' || id === '') return null;
  if (
    matchType !== 'contains' &&
    matchType !== 'startsWith' &&
    matchType !== 'exact' &&
    matchType !== 'regex'
  ) {
    return null;
  }
  if (typeof pattern !== 'string' || pattern === '') return null;
  if (typeof category !== 'string' || category === '') return null;
  if (typeof enabled !== 'boolean') return null;
  const rule: Rule = { id, matchType, pattern, category, enabled };
  if (minAmount !== undefined) {
    if (typeof minAmount !== 'number') return null;
    rule.minAmount = minAmount;
  }
  if (maxAmount !== undefined) {
    if (typeof maxAmount !== 'number') return null;
    rule.maxAmount = maxAmount;
  }
  return rule;
}

/**
 * Structurally validate unknown data into AppState, or null if unusable.
 * Individually malformed records are dropped rather than failing the whole
 * import, but a wrong overall shape is rejected.
 */
export function validateState(v: unknown): AppState | null {
  if (!isRecord(v)) return null;
  if (typeof v.version !== 'number' || v.version < 1 || v.version > CURRENT_VERSION) return null;
  if (!Array.isArray(v.transactions) || !Array.isArray(v.rules)) return null;
  const transactions = v.transactions
    .map(validateTransaction)
    .filter((t): t is Transaction => t !== null);
  const rules = v.rules.map(validateRule).filter((r): r is Rule => r !== null);
  return { version: CURRENT_VERSION, transactions, rules, budgets: validateBudgets(v.budgets) };
}

/** Budgets were added after v1 shipped; missing or malformed entries default away. */
function validateBudgets(v: unknown): Record<string, number> {
  if (!isRecord(v)) return {};
  const budgets: Record<string, number> = {};
  for (const [category, cents] of Object.entries(v)) {
    if (category !== '' && typeof cents === 'number' && Number.isInteger(cents) && cents > 0) {
      budgets[category] = cents;
    }
  }
  return budgets;
}
