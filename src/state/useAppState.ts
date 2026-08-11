import { useCallback, useEffect, useRef, useState } from 'react';
import { mergeTransactions } from '../lib/importer.ts';
import { applyRules, defaultRules } from '../lib/rules.ts';
import {
  StorageError,
  clearState,
  emptyState,
  loadState,
  saveState,
  type AppState,
} from '../lib/storage.ts';
import type { Rule, Transaction } from '../lib/types.ts';

export interface Notice {
  id: number;
  kind: 'success' | 'error';
  text: string;
}

export interface ImportSummary {
  added: number;
  skippedDuplicates: number;
  categorized: number;
}

export interface AppActions {
  importTransactions: (incoming: Transaction[]) => ImportSummary;
  setManualCategory: (txId: string, category: string | null) => void;
  clearManualCategory: (txId: string) => void;
  /** Manually categorize a batch of transactions as Transfers. */
  markAsTransfers: (txIds: string[]) => void;
  addRule: (rule: Rule) => void;
  updateRule: (rule: Rule) => void;
  deleteRule: (ruleId: string) => void;
  moveRule: (ruleId: string, direction: -1 | 1) => void;
  /** Set a monthly budget in cents for a category; null removes it. */
  setBudget: (category: string, cents: number | null) => void;
  replaceState: (next: AppState) => void;
  wipe: () => void;
  notify: (kind: Notice['kind'], text: string) => void;
  dismissNotice: (id: number) => void;
}

interface UseAppStateResult {
  state: AppState;
  /** Set when persisted data exists but could not be loaded. */
  loadError: string | null;
  notices: Notice[];
  actions: AppActions;
}

function initialLoad(): { state: AppState; loadError: string | null } {
  try {
    const stored = loadState();
    if (stored) return { state: stored, loadError: null };
    return { state: { ...emptyState(), rules: defaultRules() }, loadError: null };
  } catch (e) {
    const message = e instanceof StorageError ? e.message : 'Could not read saved data';
    // Leave the corrupt payload in place; the user decides whether to reset.
    return { state: { ...emptyState(), rules: defaultRules() }, loadError: message };
  }
}

let noticeId = 0;

export function useAppState(): UseAppStateResult {
  const [initial] = useState(initialLoad);
  const [state, setState] = useState<AppState>(initial.state);
  const [loadError, setLoadError] = useState<string | null>(initial.loadError);
  const [notices, setNotices] = useState<Notice[]>([]);
  const skipPersist = useRef(initial.loadError !== null);

  const notify = useCallback((kind: Notice['kind'], text: string) => {
    noticeId += 1;
    const id = noticeId;
    setNotices((prev) => [...prev.slice(-3), { id, kind, text }]);
    window.setTimeout(() => {
      setNotices((prev) => prev.filter((n) => n.id !== id));
    }, 6000);
  }, []);

  const dismissNotice = useCallback((id: number) => {
    setNotices((prev) => prev.filter((n) => n.id !== id));
  }, []);

  useEffect(() => {
    // Never overwrite data we failed to read; the user must reset explicitly.
    if (skipPersist.current) return;
    try {
      saveState(state);
    } catch (e) {
      const message = e instanceof StorageError ? e.message : 'Could not save your data';
      // Deferred so the effect itself doesn't set state synchronously.
      window.setTimeout(() => notify('error', message), 0);
    }
  }, [state, notify]);

  const importTransactions = useCallback((incoming: Transaction[]): ImportSummary => {
    let summary: ImportSummary = { added: 0, skippedDuplicates: 0, categorized: 0 };
    setState((prev) => {
      const merge = mergeTransactions(prev.transactions, incoming);
      const ruled = applyRules(merge.merged, prev.rules);
      summary = {
        added: merge.added,
        skippedDuplicates: merge.skippedDuplicates,
        categorized: ruled.changed,
      };
      return { ...prev, transactions: ruled.transactions };
    });
    return summary;
  }, []);

  const setManualCategory = useCallback((txId: string, category: string | null) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) =>
        t.id === txId ? { ...t, category, categorySource: category === null ? null : 'manual' } : t,
      ),
    }));
  }, []);

  const clearManualCategory = useCallback((txId: string) => {
    setState((prev) => {
      const cleared = prev.transactions.map((t) =>
        t.id === txId ? { ...t, category: null, categorySource: null } : t,
      );
      return { ...prev, transactions: applyRules(cleared, prev.rules).transactions };
    });
  }, []);

  const markAsTransfers = useCallback((txIds: string[]) => {
    const ids = new Set(txIds);
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) =>
        ids.has(t.id) ? { ...t, category: 'Transfers', categorySource: 'manual' } : t,
      ),
    }));
  }, []);

  const reapply = useCallback((prev: AppState, rules: Rule[]): AppState => {
    return { ...prev, rules, transactions: applyRules(prev.transactions, rules).transactions };
  }, []);

  const addRule = useCallback(
    (rule: Rule) => {
      setState((prev) => reapply(prev, [...prev.rules, rule]));
    },
    [reapply],
  );

  const updateRule = useCallback(
    (rule: Rule) => {
      setState((prev) =>
        reapply(
          prev,
          prev.rules.map((r) => (r.id === rule.id ? rule : r)),
        ),
      );
    },
    [reapply],
  );

  const deleteRule = useCallback(
    (ruleId: string) => {
      setState((prev) =>
        reapply(
          prev,
          prev.rules.filter((r) => r.id !== ruleId),
        ),
      );
    },
    [reapply],
  );

  const moveRule = useCallback(
    (ruleId: string, direction: -1 | 1) => {
      setState((prev) => {
        const index = prev.rules.findIndex((r) => r.id === ruleId);
        const target = index + direction;
        if (index === -1 || target < 0 || target >= prev.rules.length) return prev;
        const rules = [...prev.rules];
        const a = rules[index] as Rule;
        rules[index] = rules[target] as Rule;
        rules[target] = a;
        return reapply(prev, rules);
      });
    },
    [reapply],
  );

  const setBudget = useCallback((category: string, cents: number | null) => {
    setState((prev) => {
      const budgets = { ...prev.budgets };
      if (cents === null) {
        delete budgets[category];
      } else {
        budgets[category] = cents;
      }
      return { ...prev, budgets };
    });
  }, []);

  const replaceState = useCallback((next: AppState) => {
    skipPersist.current = false;
    setLoadError(null);
    setState(next);
  }, []);

  const wipe = useCallback(() => {
    clearState();
    skipPersist.current = false;
    setLoadError(null);
    setState({ ...emptyState(), rules: defaultRules() });
  }, []);

  return {
    state,
    loadError,
    notices,
    actions: {
      importTransactions,
      setManualCategory,
      clearManualCategory,
      markAsTransfers,
      addRule,
      updateRule,
      deleteRule,
      moveRule,
      setBudget,
      replaceState,
      wipe,
      notify,
      dismissNotice,
    },
  };
}
