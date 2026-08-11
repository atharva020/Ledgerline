import { useMemo, useState } from 'react';
import {
  formatCents,
  formatMonth,
  knownCategories,
  knownMonths,
  UNCATEGORIZED,
} from '../lib/aggregate.ts';
import type { AppState } from '../lib/storage.ts';
import type { Transaction } from '../lib/types.ts';
import { findTransferCandidates } from '../lib/transfers.ts';
import type { AppActions } from '../state/useAppState.ts';

interface Props {
  state: AppState;
  actions: AppActions;
  onMakeRule: (seed: { pattern: string; category: string }) => void;
}

const PAGE_SIZE = 100;
const NEW_CATEGORY = '__new__';
const CLEAR_CATEGORY = '__clear__';

type SortKey = 'date' | 'description' | 'category' | 'amount';

const SORT_LABELS: Record<SortKey, string> = {
  date: 'Date',
  description: 'Description',
  category: 'Category',
  amount: 'Amount',
};

function compareBy(key: SortKey, a: Transaction, b: Transaction): number {
  switch (key) {
    case 'date':
      return a.date.localeCompare(b.date);
    case 'description':
      return a.description.localeCompare(b.description, undefined, { sensitivity: 'base' });
    case 'category':
      return (a.category ?? '\uffff').localeCompare(b.category ?? '\uffff');
    case 'amount':
      return a.amount - b.amount;
  }
}

export function TransactionsPanel({ state, actions, onMakeRule }: Props) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [month, setMonth] = useState('');
  const [account, setAccount] = useState('');
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [addingCategoryFor, setAddingCategoryFor] = useState<string | null>(null);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  function toggleSort(key: SortKey) {
    if (key === sortKey) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'date' || key === 'amount' ? 'desc' : 'asc');
    }
  }

  const categories = useMemo(
    () =>
      knownCategories(
        state.transactions,
        state.rules.map((r) => r.category),
      ),
    [state.transactions, state.rules],
  );
  const months = useMemo(() => knownMonths(state.transactions), [state.transactions]);
  const accounts = useMemo(
    () => [...new Set(state.transactions.map((t) => t.account))].sort(),
    [state.transactions],
  );

  const transferCandidates = useMemo(
    () => findTransferCandidates(state.transactions),
    [state.transactions],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.transactions.filter((t) => {
      if (q && !t.description.toLowerCase().includes(q)) return false;
      if (month && !t.date.startsWith(month)) return false;
      if (account && t.account !== account) return false;
      if (category === UNCATEGORIZED) return t.category === null;
      if (category && t.category !== category) return false;
      return true;
    });
  }, [state.transactions, search, category, month, account]);

  const sorted = useMemo(() => {
    const sign = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort(
      (a, b) => sign * compareBy(sortKey, a, b) || a.id.localeCompare(b.id),
    );
  }, [filtered, sortKey, sortDir]);

  const totalCents = useMemo(() => filtered.reduce((acc, t) => acc + t.amount, 0), [filtered]);

  function changeCategory(tx: Transaction, value: string) {
    if (value === CLEAR_CATEGORY) {
      actions.clearManualCategory(tx.id);
      return;
    }
    if (value === NEW_CATEGORY) {
      setAddingCategoryFor(tx.id);
      setNewCategoryName('');
      return;
    }
    actions.setManualCategory(tx.id, value);
  }

  function commitNewCategory(tx: Transaction) {
    const name = newCategoryName.trim();
    if (name !== '') {
      actions.setManualCategory(tx.id, name);
    }
    setAddingCategoryFor(null);
    setNewCategoryName('');
  }

  if (state.transactions.length === 0) {
    return (
      <section>
        <h1 className="panel-title">Transactions</h1>
        <div className="empty-state">
          <p>
            <strong>No transactions yet.</strong>
          </p>
          <p>Import a CSV statement from the Import tab to get started.</p>
        </div>
      </section>
    );
  }

  return (
    <section>
      <div className="panel-head">
        <h1 className="panel-title">Transactions</h1>
        <div className="filters">
          <input
            type="search"
            placeholder="Search descriptions…"
            aria-label="Search descriptions"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setVisible(PAGE_SIZE);
            }}
          />
          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setVisible(PAGE_SIZE);
            }}
          >
            <option value="">All categories</option>
            <option value={UNCATEGORIZED}>Uncategorized</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by month"
            value={month}
            onChange={(e) => {
              setMonth(e.target.value);
              setVisible(PAGE_SIZE);
            }}
          >
            <option value="">All months</option>
            {months.map((m) => (
              <option key={m} value={m}>
                {formatMonth(m)}
              </option>
            ))}
          </select>
          {accounts.length > 1 && (
            <select
              aria-label="Filter by account"
              value={account}
              onChange={(e) => {
                setAccount(e.target.value);
                setVisible(PAGE_SIZE);
              }}
            >
              <option value="">All accounts</option>
              {accounts.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {transferCandidates.length > 0 && (
        <div className="banner-info">
          <span>
            {transferCandidates.length} transaction{transferCandidates.length === 1 ? '' : 's'} look
            like transfers between your own accounts (equal and opposite amounts, a few days apart).
            Categorizing them as Transfers keeps them out of your spending numbers.
          </span>
          <button
            className="btn btn-secondary btn-small"
            onClick={() => {
              actions.markAsTransfers(transferCandidates);
              actions.notify(
                'success',
                `${transferCandidates.length} transactions categorized as Transfers.`,
              );
            }}
          >
            Categorize as Transfers
          </button>
        </div>
      )}

      <p className="muted small">
        {filtered.length} of {state.transactions.length} transactions, net{' '}
        <span className={`num ${totalCents < 0 ? 'debit' : 'credit'}`}>
          {formatCents(totalCents)}
        </span>
      </p>

      {filtered.length === 0 ? (
        <div className="empty-state">
          <p>
            <strong>Nothing matches these filters.</strong>
          </p>
          <p>Try clearing the search or picking a different month.</p>
        </div>
      ) : (
        <div className="table-scroll">
          <table className="ledger">
            <thead>
              <tr>
                {(Object.keys(SORT_LABELS) as SortKey[]).map((key) => (
                  <th
                    key={key}
                    scope="col"
                    className={key === 'amount' ? 'num' : undefined}
                    aria-sort={
                      sortKey === key ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined
                    }
                  >
                    <button
                      type="button"
                      className="th-sort"
                      onClick={() => toggleSort(key)}
                      title={`Sort by ${SORT_LABELS[key].toLowerCase()}`}
                    >
                      {SORT_LABELS[key]}
                      {sortKey === key ? (sortDir === 'asc' ? ' ▲' : ' ▼') : ''}
                    </button>
                  </th>
                ))}
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {sorted.slice(0, visible).map((t) => (
                <tr key={t.id}>
                  <td className="date-cell">{t.date}</td>
                  <td>{t.description}</td>
                  <td>
                    {addingCategoryFor === t.id ? (
                      <input
                        type="text"
                        autoFocus
                        aria-label={`New category name for ${t.description}`}
                        placeholder="Category name"
                        maxLength={40}
                        value={newCategoryName}
                        onChange={(e) => setNewCategoryName(e.target.value)}
                        onBlur={() => commitNewCategory(t)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            commitNewCategory(t);
                          }
                          if (e.key === 'Escape') {
                            setAddingCategoryFor(null);
                            setNewCategoryName('');
                          }
                        }}
                      />
                    ) : (
                      <select
                        aria-label={`Category for ${t.description} on ${t.date}`}
                        value={t.category ?? ''}
                        onChange={(e) => changeCategory(t, e.target.value)}
                      >
                        <option value="" disabled>
                          Uncategorized
                        </option>
                        {categories.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                        <option value={NEW_CATEGORY}>New category…</option>
                        {(t.categorySource === 'manual' || t.category !== null) && (
                          <option value={CLEAR_CATEGORY}>Clear (use rules)</option>
                        )}
                      </select>
                    )}{' '}
                    {t.categorySource === 'manual' && (
                      <span
                        className="badge badge-manual"
                        title="Set by hand; rules will not change it"
                      >
                        manual
                      </span>
                    )}
                  </td>
                  <td className={`num ${t.amount < 0 ? 'debit' : 'credit'}`}>
                    {formatCents(t.amount)}
                  </td>
                  <td>
                    <button
                      className="btn btn-secondary btn-small"
                      onClick={() =>
                        onMakeRule({
                          pattern: t.description.toLowerCase(),
                          category: t.category ?? '',
                        })
                      }
                      title="Create a categorization rule from this transaction"
                    >
                      Make rule
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length > visible && (
            <p style={{ textAlign: 'center', marginTop: 12 }}>
              <button
                className="btn btn-secondary"
                onClick={() => setVisible((v) => v + PAGE_SIZE)}
              >
                Show {Math.min(PAGE_SIZE, filtered.length - visible)} more
              </button>
            </p>
          )}
        </div>
      )}
    </section>
  );
}
