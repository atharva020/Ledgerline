import { UNCATEGORIZED } from './aggregate.ts';
import type { Transaction } from './types.ts';

function csvField(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/** Serialize the categorized ledger to RFC 4180 CSV, newest first as displayed. */
export function transactionsToCsv(transactions: Transaction[]): string {
  const header = 'date,description,amount,category,account';
  const lines = transactions.map((t) =>
    [
      t.date,
      csvField(t.description),
      (t.amount / 100).toFixed(2),
      csvField(t.category ?? UNCATEGORIZED),
      csvField(t.account),
    ].join(','),
  );
  return [header, ...lines].join('\r\n') + '\r\n';
}
