/** A normalized transaction. Amounts are integer cents; negative = money out. */
export interface Transaction {
  /** Stable content hash of (date, amount, normalized description). */
  id: string;
  /** ISO date, yyyy-mm-dd. */
  date: string;
  description: string;
  /** Integer cents. Negative for spending, positive for income. */
  amount: number;
  /** User-supplied label for the import source, e.g. "Chase checking". */
  account: string;
  category: string | null;
  /** How the category was assigned. Manual assignments are never overwritten by rules. */
  categorySource: 'rule' | 'manual' | null;
}

export type RuleMatchType = 'contains' | 'startsWith' | 'exact' | 'regex';

export interface Rule {
  id: string;
  matchType: RuleMatchType;
  /** Pattern matched against the transaction description (case-insensitive). */
  pattern: string;
  /** Optional bounds in cents, inclusive, applied to the signed amount. */
  minAmount?: number;
  maxAmount?: number;
  category: string;
  enabled: boolean;
}

export type AmountConvention =
  | { kind: 'signed'; column: number }
  | { kind: 'debitCredit'; debitColumn: number; creditColumn: number };

/** Column mapping used to turn parsed CSV rows into transactions. */
export interface ColumnMapping {
  dateColumn: number;
  dateFormat: DateOrder;
  descriptionColumn: number;
  amount: AmountConvention;
  hasHeader: boolean;
}

export type DateOrder = 'DMY' | 'MDY' | 'YMD';

export interface ParsedCsv {
  delimiter: string;
  rows: string[][];
}
