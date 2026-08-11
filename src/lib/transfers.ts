import type { Transaction } from './types.ts';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function daysBetween(a: string, b: string): number {
  return Math.abs(Date.parse(a) - Date.parse(b)) / MS_PER_DAY;
}

/**
 * Find likely self-transfer pairs: two transactions on *different* accounts with
 * equal and opposite non-zero amounts, at most `maxDaysApart` days apart, that
 * aren't already categorized as Transfers. Greedy: each transaction joins at
 * most one pair. Returns the ids of every paired transaction.
 */
export function findTransferCandidates(transactions: Transaction[], maxDaysApart = 3): string[] {
  const candidates = transactions.filter((t) => t.amount !== 0 && t.category !== 'Transfers');
  // Index outflows by absolute amount for O(n) pairing instead of O(n²).
  const outflowsByAmount = new Map<number, Transaction[]>();
  for (const t of candidates) {
    if (t.amount < 0) {
      const list = outflowsByAmount.get(-t.amount) ?? [];
      list.push(t);
      outflowsByAmount.set(-t.amount, list);
    }
  }
  const paired = new Set<string>();
  for (const inflow of candidates) {
    if (inflow.amount <= 0 || paired.has(inflow.id)) continue;
    const outflows = outflowsByAmount.get(inflow.amount);
    if (!outflows) continue;
    const match = outflows.find(
      (o) =>
        !paired.has(o.id) &&
        o.account !== inflow.account &&
        daysBetween(o.date, inflow.date) <= maxDaysApart,
    );
    if (match) {
      paired.add(inflow.id);
      paired.add(match.id);
    }
  }
  return [...paired];
}
