import { useMemo, useState } from 'react';
import {
  categoryBreakdown,
  categorySpendingByMonth,
  formatCents,
  formatMonth,
  knownCategories,
  knownMonths,
  monthlyTotals,
  monthOf,
  topMerchants,
} from '../lib/aggregate.ts';
import type { AppState } from '../lib/storage.ts';
import type { AppActions } from '../state/useAppState.ts';

interface Props {
  state: AppState;
  actions: AppActions;
  onGoToImport: () => void;
}

export function DashboardPanel({ state, actions, onGoToImport }: Props) {
  const months = useMemo(() => knownMonths(state.transactions), [state.transactions]);
  const [selectedMonth, setSelectedMonth] = useState('');
  const month = selectedMonth || months[0] || '';

  // Money moved between your own accounts is neither income nor spending.
  const analyzed = useMemo(
    () => state.transactions.filter((t) => t.category !== 'Transfers'),
    [state.transactions],
  );
  const excludedTransfers = state.transactions.length - analyzed.length;
  const totals = useMemo(() => monthlyTotals(analyzed), [analyzed]);
  const monthTx = useMemo(
    () => analyzed.filter((t) => monthOf(t.date) === month),
    [analyzed, month],
  );
  const breakdown = useMemo(() => categoryBreakdown(monthTx), [monthTx]);
  const merchants = useMemo(() => topMerchants(monthTx), [monthTx]);
  const monthTotal = totals.find((t) => t.month === month);
  // Last 6 known months ascending, for trend sparklines.
  const trendMonths = useMemo(() => [...months].reverse().slice(-6), [months]);

  if (state.transactions.length === 0) {
    return (
      <section>
        <h1 className="panel-title">Dashboard</h1>
        <div className="empty-state">
          <p>
            <strong>Nothing to show yet.</strong>
          </p>
          <p>Import a bank statement and your spending picture appears here.</p>
          <p>
            <button className="btn" onClick={onGoToImport}>
              Import a statement
            </button>
          </p>
        </div>
      </section>
    );
  }

  return (
    <section>
      <div className="panel-head panel-head-deep">
        <h1 className="panel-title">Dashboard</h1>
        <div className="filters">
          <label>
            Month
            <select
              value={month}
              onChange={(e) => setSelectedMonth(e.target.value)}
              aria-label="Select month for breakdown"
            >
              {months.map((m) => (
                <option key={m} value={m}>
                  {formatMonth(m)}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat">
          <div className="label">Income · {formatMonth(month)}</div>
          <div className="value credit">{formatCents(monthTotal?.income ?? 0)}</div>
        </div>
        <div className="stat">
          <div className="label">Spending · {formatMonth(month)}</div>
          <div className="value debit">{formatCents(monthTotal?.spending ?? 0)}</div>
        </div>
        <div className="stat">
          <div className="label">Net · {formatMonth(month)}</div>
          <div className={`value ${(monthTotal?.net ?? 0) < 0 ? 'debit' : 'credit'}`}>
            {formatCents(monthTotal?.net ?? 0)}
          </div>
        </div>
        <div className="stat">
          <div className="label">Transactions</div>
          <div className="value">{monthTx.length}</div>
        </div>
      </div>

      {excludedTransfers > 0 && (
        <p className="muted small">
          {excludedTransfers} transaction{excludedTransfers === 1 ? '' : 's'} categorized as
          Transfers {excludedTransfers === 1 ? 'is' : 'are'} excluded from these numbers.
        </p>
      )}

      <div className="dash-grid">
        <div className="card">
          <h2>Monthly cash flow</h2>
          <MonthlyChart totals={totals} />
        </div>

        <div className="card">
          <h2>Spending by category — {formatMonth(month)}</h2>
          {breakdown.length === 0 ? (
            <p className="muted">No spending recorded in {formatMonth(month)}.</p>
          ) : (
            <BarList
              items={breakdown.map((b) => ({
                label: b.category,
                value: b.spending,
                detail: `${b.count} transaction${b.count === 1 ? '' : 's'}`,
                trend:
                  trendMonths.length > 1
                    ? categorySpendingByMonth(analyzed, b.category, trendMonths)
                    : undefined,
              }))}
            />
          )}
          {trendMonths.length > 1 && (
            <p className="muted small">
              Trend lines cover {formatMonth(trendMonths[0] as string)}–
              {formatMonth(trendMonths[trendMonths.length - 1] as string)}.
            </p>
          )}
        </div>

        <BudgetsCard state={state} actions={actions} month={month} breakdown={breakdown} />

        <div className="card">
          <h2>Top merchants — {formatMonth(month)}</h2>
          {merchants.length === 0 ? (
            <p className="muted">No spending recorded in {formatMonth(month)}.</p>
          ) : (
            <BarList
              items={merchants.map((m) => ({
                label: m.merchant,
                value: m.spending,
                detail: `${m.count}×`,
              }))}
            />
          )}
        </div>
      </div>
    </section>
  );
}

interface MonthlyChartProps {
  totals: ReturnType<typeof monthlyTotals>;
}

/** Grouped income/spending bar chart, hand-rolled SVG. */
function MonthlyChart({ totals }: MonthlyChartProps) {
  const shown = totals.slice(-12);
  const max = Math.max(1, ...shown.flatMap((t) => [t.income, t.spending]));
  const barWidth = 22;
  const groupGap = 26;
  const groupWidth = barWidth * 2 + 4;
  const chartHeight = 180;
  const labelHeight = 34;
  const width = shown.length * (groupWidth + groupGap) + groupGap;
  const height = chartHeight + labelHeight;

  const scale = (v: number) => Math.max(2, (v / max) * (chartHeight - 10));

  return (
    <div className="chart-wrap">
      <div className="chart-legend" aria-hidden="true">
        <span>
          <span className="legend-swatch" style={{ background: 'var(--credit)' }} />
          Income
        </span>
        <span>
          <span className="legend-swatch" style={{ background: 'var(--debit)' }} />
          Spending
        </span>
      </div>
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={`Monthly cash flow: ${shown
          .map(
            (t) =>
              `${formatMonth(t.month)} income ${formatCents(t.income)}, spending ${formatCents(t.spending)}`,
          )
          .join('; ')}`}
      >
        <line
          x1={0}
          y1={chartHeight + 0.5}
          x2={width}
          y2={chartHeight + 0.5}
          stroke="var(--ink)"
          strokeWidth={1}
        />
        {shown.map((t, i) => {
          const x = groupGap + i * (groupWidth + groupGap);
          const incomeH = scale(t.income);
          const spendH = scale(t.spending);
          return (
            <g key={t.month}>
              <title>
                {formatMonth(t.month)}: income {formatCents(t.income)}, spending{' '}
                {formatCents(t.spending)}
              </title>
              <rect
                x={x}
                y={chartHeight - incomeH}
                width={barWidth}
                height={incomeH}
                fill="var(--credit)"
                rx={2}
              />
              <rect
                x={x + barWidth + 4}
                y={chartHeight - spendH}
                width={barWidth}
                height={spendH}
                fill="var(--debit)"
                rx={2}
              />
              <text
                x={x + groupWidth / 2}
                y={chartHeight + 20}
                textAnchor="middle"
                fontSize={11}
                fontFamily="var(--mono)"
                fill="var(--ink-soft)"
              >
                {formatMonth(t.month)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

interface BarListProps {
  items: { label: string; value: number; detail: string; trend?: number[] }[];
}

/** Horizontal bar list where widths are proportional to the largest value. */
function BarList({ items }: BarListProps) {
  const max = Math.max(1, ...items.map((i) => i.value));
  const hasTrends = items.some((i) => i.trend);
  return (
    <div>
      {items.map((item) => (
        <div className={`bar-row${hasTrends ? ' with-trend' : ''}`} key={item.label}>
          <span
            title={item.label}
            style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
          >
            {item.label}
          </span>
          <div
            className="bar-track"
            role="img"
            aria-label={`${item.label}: ${formatCents(item.value)} (${item.detail})`}
          >
            <div className="bar-fill" style={{ width: `${(item.value / max) * 100}%` }} />
          </div>
          {hasTrends && (
            <span className="sparkline-cell">
              {item.trend && <Sparkline values={item.trend} label={`${item.label} trend`} />}
            </span>
          )}
          <span className="num" title={item.detail}>
            {formatCents(item.value)}
          </span>
        </div>
      ))}
    </div>
  );
}

interface SparklineProps {
  values: number[];
  label: string;
}

/** Tiny polyline showing a category's month-over-month spending shape. */
function Sparkline({ values, label }: SparklineProps) {
  const width = 72;
  const height = 20;
  const max = Math.max(1, ...values);
  const step = values.length > 1 ? width / (values.length - 1) : width;
  const points = values
    .map((v, i) => `${(i * step).toFixed(1)},${(height - 2 - (v / max) * (height - 4)).toFixed(1)}`)
    .join(' ');
  return (
    <svg
      width={width}
      height={height}
      role="img"
      aria-label={`${label}: ${values.map((v) => formatCents(v)).join(', ')}`}
    >
      <polyline
        points={points}
        fill="none"
        stroke="var(--accent)"
        strokeWidth={1.5}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

interface BudgetsCardProps {
  state: AppState;
  actions: AppActions;
  month: string;
  breakdown: ReturnType<typeof categoryBreakdown>;
}

function BudgetsCard({ state, actions, month, breakdown }: BudgetsCardProps) {
  const [category, setCategory] = useState('');
  const [amount, setAmount] = useState('');
  const [budgetError, setBudgetError] = useState<string | null>(null);

  const categories = useMemo(
    () =>
      knownCategories(
        state.transactions,
        state.rules.map((r) => r.category),
      ),
    [state.transactions, state.rules],
  );
  const spentByCategory = useMemo(
    () => new Map(breakdown.map((b) => [b.category, b.spending])),
    [breakdown],
  );
  const budgetEntries = Object.entries(state.budgets).sort(([a], [b]) => a.localeCompare(b));

  function addBudget() {
    const cat = category.trim();
    if (cat === '') {
      setBudgetError('Choose a category first');
      return;
    }
    if (!/^\d+(\.\d{1,2})?$/.test(amount.trim()) || Number(amount) <= 0) {
      setBudgetError('Budget must be a positive amount like 400 or 250.50');
      return;
    }
    actions.setBudget(cat, Math.round(Number(amount) * 100));
    actions.notify('success', `Budget set: ${cat} at ${amount}/month.`);
    setCategory('');
    setAmount('');
    setBudgetError(null);
  }

  return (
    <div className="card">
      <h2>Budgets — {formatMonth(month)}</h2>
      {budgetEntries.length === 0 && (
        <p className="muted small">
          No budgets yet. Set a monthly target per category and this card shows how the selected
          month tracks against it.
        </p>
      )}
      {budgetEntries.map(([cat, budget]) => {
        const spent = spentByCategory.get(cat) ?? 0;
        const over = spent > budget;
        const pct = Math.min(100, (spent / budget) * 100);
        return (
          <div className="bar-row" key={cat}>
            <span>{cat}</span>
            <div
              className="bar-track"
              role="img"
              aria-label={`${cat}: spent ${formatCents(spent)} of ${formatCents(budget)} budget${over ? ' — over budget' : ''}`}
            >
              <div
                className="bar-fill"
                style={{
                  width: `${pct}%`,
                  background: over ? 'var(--debit)' : 'var(--credit)',
                }}
              />
            </div>
            <span className={`num ${over ? 'debit' : ''}`}>
              {formatCents(spent)} / {formatCents(budget)}{' '}
              <button
                className="btn btn-secondary btn-small btn-icon"
                aria-label={`Remove budget for ${cat}`}
                title="Remove budget"
                onClick={() => actions.setBudget(cat, null)}
              >
                ×
              </button>
            </span>
          </div>
        );
      })}
      <form
        className="field-row"
        onSubmit={(e) => {
          e.preventDefault();
          addBudget();
        }}
      >
        <label>
          Category
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Budget category"
          >
            <option value="">Choose…</option>
            {categories
              .filter((c) => !(c in state.budgets))
              .map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
          </select>
        </label>
        <label>
          Monthly budget
          <input
            type="text"
            inputMode="decimal"
            placeholder="400.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
        <button className="btn btn-secondary" type="submit">
          Set budget
        </button>
      </form>
      {budgetError && (
        <p className="error-text" role="alert">
          {budgetError}
        </p>
      )}
    </div>
  );
}
