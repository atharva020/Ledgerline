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
import { newRuleId } from '../lib/rules.ts';
import { findTransferCandidates } from '../lib/transfers.ts';
import type { AppActions } from '../state/useAppState.ts';

interface Props {
  state: AppState;
  actions: AppActions;
}

const PAGE_SIZE = 100;
const NEW_CATEGORY = '__new__';
const CLEAR_CATEGORY = '__clear__';

export function TransactionsPanel({ state, actions }: Props) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [month, setMonth] = useState('');
  const [account, setAccount] = useState('');
  const [visible, setVisible] = useState(PAGE_SIZE);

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

  const totalCents = useMemo(() => filtered.reduce((acc, t) => acc + t.amount, 0), [filtered]);

  function changeCategory(tx: Transaction, value: string) {
    if (value === CLEAR_CATEGORY) {
      actions.clearManualCategory(tx.id);
      return;
    }
    if (value === NEW_CATEGORY) {
      const name = window.prompt('New category name:');
      if (name && name.trim() !== '') {
        actions.setManualCategory(tx.id, name.trim());
      }
      return;
    }
    actions.setManualCategory(tx.id, value);
  }

  function makeRuleFrom(tx: Transaction) {
    const pattern = window.prompt(
      'Create a rule: transactions whose description contains…',
      tx.description.toLowerCase(),
    );
    if (!pattern || pattern.trim() === '') return;
    const cat = window.prompt('…get this category:', tx.category ?? '');
    if (!cat || cat.trim() === '') return;
    actions.addRule({
      id: newRuleId(),
      matchType: 'contains',
      pattern: pattern.trim(),
      category: cat.trim(),
      enabled: true,
    });
    actions.notify('success', `Rule created: "${pattern.trim()}" → ${cat.trim()}.`);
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
      <h1 className="panel-title">Transactions</h1>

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
                <th scope="col">Date</th>
                <th scope="col">Description</th>
                <th scope="col">Category</th>
                <th scope="col" className="num">
                  Amount
                </th>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, visible).map((t) => (
                <tr key={t.id}>
                  <td className="date-cell">{t.date}</td>
                  <td>{t.description}</td>
                  <td>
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
                    </select>{' '}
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
                      onClick={() => makeRuleFrom(t)}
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
