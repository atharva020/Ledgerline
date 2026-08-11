import { useMemo, useState } from 'react';
import {
  categoryBreakdown,
  formatCents,
  formatMonth,
  knownMonths,
  monthlyTotals,
  monthOf,
  topMerchants,
} from '../lib/aggregate.ts';
import type { AppState } from '../lib/storage.ts';

interface Props {
  state: AppState;
  onGoToImport: () => void;
}

export function DashboardPanel({ state, onGoToImport }: Props) {
  const months = useMemo(() => knownMonths(state.transactions), [state.transactions]);
  const [selectedMonth, setSelectedMonth] = useState('');
  const month = selectedMonth || months[0] || '';

  const totals = useMemo(() => monthlyTotals(state.transactions), [state.transactions]);
  const monthTx = useMemo(
    () => state.transactions.filter((t) => monthOf(t.date) === month),
    [state.transactions, month],
  );
  const breakdown = useMemo(() => categoryBreakdown(monthTx), [monthTx]);
  const merchants = useMemo(() => topMerchants(monthTx), [monthTx]);
  const monthTotal = totals.find((t) => t.month === month);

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
            }))}
          />
        )}
      </div>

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
  items: { label: string; value: number; detail: string }[];
}

/** Horizontal bar list where widths are proportional to the largest value. */
function BarList({ items }: BarListProps) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div>
      {items.map((item) => (
        <div className="bar-row" key={item.label}>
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
          <span className="num" title={item.detail}>
            {formatCents(item.value)}
          </span>
        </div>
      ))}
    </div>
  );
}
