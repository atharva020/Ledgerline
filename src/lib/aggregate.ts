import type { Transaction } from './types.ts';

export const UNCATEGORIZED = 'Uncategorized';

/** yyyy-mm key for a transaction date. */
export function monthOf(date: string): string {
  return date.slice(0, 7);
}

export interface MonthlyTotals {
  month: string;
  /** Sum of positive amounts, cents. */
  income: number;
  /** Sum of negative amounts as a positive number, cents. */
  spending: number;
  net: number;
}

/** Income/spending per month, sorted ascending by month. */
export function monthlyTotals(transactions: Transaction[]): MonthlyTotals[] {
  const byMonth = new Map<string, { income: number; spending: number }>();
  for (const t of transactions) {
    const key = monthOf(t.date);
    const entry = byMonth.get(key) ?? { income: 0, spending: 0 };
    if (t.amount >= 0) entry.income += t.amount;
    else entry.spending += -t.amount;
    byMonth.set(key, entry);
  }
  return [...byMonth.entries()]
    .map(([month, { income, spending }]) => ({ month, income, spending, net: income - spending }))
    .sort((a, b) => a.month.localeCompare(b.month));
}

export interface CategoryTotal {
  category: string;
  /** Spending in this category as a positive number, cents. */
  spending: number;
  count: number;
}

/** Spending by category for the given transactions (income excluded), largest first. */
export function categoryBreakdown(transactions: Transaction[]): CategoryTotal[] {
  const byCategory = new Map<string, { spending: number; count: number }>();
  for (const t of transactions) {
    if (t.amount >= 0) continue;
    const key = t.category ?? UNCATEGORIZED;
    const entry = byCategory.get(key) ?? { spending: 0, count: 0 };
    entry.spending += -t.amount;
    entry.count += 1;
    byCategory.set(key, entry);
  }
  return [...byCategory.entries()]
    .map(([category, v]) => ({ category, ...v }))
    .sort((a, b) => b.spending - a.spending || a.category.localeCompare(b.category));
}

export interface MerchantTotal {
  merchant: string;
  spending: number;
  count: number;
}

/**
 * Top merchants by spend. Merchant names are derived from descriptions by
 * stripping trailing store/reference numbers.
 */
export function topMerchants(transactions: Transaction[], limit = 8): MerchantTotal[] {
  const byMerchant = new Map<string, { spending: number; count: number }>();
  for (const t of transactions) {
    if (t.amount >= 0) continue;
    const merchant = merchantName(t.description);
    const entry = byMerchant.get(merchant) ?? { spending: 0, count: 0 };
    entry.spending += -t.amount;
    entry.count += 1;
    byMerchant.set(merchant, entry);
  }
  return [...byMerchant.entries()]
    .map(([merchant, v]) => ({ merchant, ...v }))
    .sort((a, b) => b.spending - a.spending || a.merchant.localeCompare(b.merchant))
    .slice(0, limit);
}

/** Strip trailing store numbers / reference codes: "TRADER JOES #512" → "TRADER JOES". */
export function merchantName(description: string): string {
  const stripped = description
    .replace(/[#*]\s*\d+\s*$/g, '')
    .replace(/\s+\d{3,}\s*$/g, '')
    .trim();
  return stripped === '' ? description.trim() : stripped;
}

/** Distinct categories present in transactions plus rule targets, sorted. */
export function knownCategories(transactions: Transaction[], ruleCategories: string[]): string[] {
  const set = new Set<string>(ruleCategories);
  for (const t of transactions) {
    if (t.category) set.add(t.category);
  }
  return [...set].sort((a, b) => a.localeCompare(b));
}

/** Distinct months present, newest first. */
export function knownMonths(transactions: Transaction[]): string[] {
  const set = new Set(transactions.map((t) => monthOf(t.date)));
  return [...set].sort((a, b) => b.localeCompare(a));
}

/**
 * Spending (positive cents) for one category across the given months, in the
 * same order as `months`. Used for trend sparklines.
 */
export function categorySpendingByMonth(
  transactions: Transaction[],
  category: string,
  months: string[],
): number[] {
  const totals = new Map<string, number>(months.map((m) => [m, 0]));
  for (const t of transactions) {
    if (t.amount >= 0) continue;
    const key = t.category ?? UNCATEGORIZED;
    if (key !== category) continue;
    const m = monthOf(t.date);
    if (totals.has(m)) totals.set(m, (totals.get(m) ?? 0) + -t.amount);
  }
  return months.map((m) => totals.get(m) ?? 0);
}

export function formatCents(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const units = Math.floor(abs / 100);
  const rest = String(abs % 100).padStart(2, '0');
  return `${sign}${units.toLocaleString('en-US')}.${rest}`;
}

/** "2024-03" → "Mar 2024" for display. */
export function formatMonth(month: string): string {
  const [y, m] = month.split('-');
  const names = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const idx = Number(m) - 1;
  const name = names[idx];
  return name && y ? `${name} ${y}` : month;
}
