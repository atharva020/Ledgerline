import type { Rule, RuleMatchType, Transaction } from './types.ts';

/** Validate a rule's pattern; returns an error message or null if valid. */
export function validateRulePattern(matchType: RuleMatchType, pattern: string): string | null {
  if (pattern.trim() === '') {
    return 'Pattern cannot be empty';
  }
  if (matchType === 'regex') {
    try {
      new RegExp(pattern, 'i');
    } catch (e) {
      return `Invalid regular expression: ${e instanceof Error ? e.message : String(e)}`;
    }
  }
  return null;
}

/** Does a single rule match a transaction? Invalid regexes never match. */
export function ruleMatches(rule: Rule, tx: Transaction): boolean {
  if (!rule.enabled) return false;
  if (rule.minAmount !== undefined && tx.amount < rule.minAmount) return false;
  if (rule.maxAmount !== undefined && tx.amount > rule.maxAmount) return false;

  const desc = tx.description.toLowerCase();
  const pattern = rule.pattern.toLowerCase();
  switch (rule.matchType) {
    case 'contains':
      return desc.includes(pattern);
    case 'startsWith':
      return desc.startsWith(pattern);
    case 'exact':
      return desc === pattern;
    case 'regex': {
      try {
        return new RegExp(rule.pattern, 'i').test(tx.description);
      } catch {
        return false;
      }
    }
  }
}

/** First matching rule wins (rules are ordered). Returns null when none match. */
export function firstMatchingRule(rules: Rule[], tx: Transaction): Rule | null {
  for (const rule of rules) {
    if (ruleMatches(rule, tx)) return rule;
  }
  return null;
}

export interface ApplyRulesResult {
  transactions: Transaction[];
  changed: number;
}

/**
 * Apply rules to every transaction. Manual categorizations are never touched.
 * Rule-assigned categories are recomputed from scratch (so deleting or editing
 * a rule un-categorizes or re-categorizes as expected).
 */
export function applyRules(transactions: Transaction[], rules: Rule[]): ApplyRulesResult {
  let changed = 0;
  const next = transactions.map((tx) => {
    if (tx.categorySource === 'manual') return tx;
    const match = firstMatchingRule(rules, tx);
    const category = match ? match.category : null;
    const categorySource: Transaction['categorySource'] = match ? 'rule' : null;
    if (tx.category === category && tx.categorySource === categorySource) return tx;
    changed += 1;
    return { ...tx, category, categorySource };
  });
  return { transactions: changed > 0 ? next : transactions, changed };
}

let ruleIdCounter = 0;

/** Unique-enough rule id: time component plus a monotonic counter. */
export function newRuleId(): string {
  ruleIdCounter += 1;
  return `r-${Date.now().toString(36)}-${ruleIdCounter.toString(36)}`;
}

/** Starter rules covering common merchant patterns. All editable/deletable. */
export function defaultRules(): Rule[] {
  const make = (
    pattern: string,
    category: string,
    matchType: RuleMatchType = 'contains',
  ): Rule => ({
    id: newRuleId(),
    matchType,
    pattern,
    category,
    enabled: true,
  });
  return [
    make('payroll', 'Income'),
    make('salary', 'Income'),
    make('gehalt', 'Income'),
    make('interest', 'Income'),
    make('rent', 'Housing'),
    make('mortgage', 'Housing'),
    make('grocery', 'Groceries'),
    make('supermarket', 'Groceries'),
    make('trader joe', 'Groceries'),
    make('whole foods', 'Groceries'),
    make('rewe', 'Groceries'),
    make('aldi', 'Groceries'),
    make('lidl', 'Groceries'),
    make('uber eats', 'Eating out'),
    make('doordash', 'Eating out'),
    make('restaurant', 'Eating out'),
    make('coffee', 'Eating out'),
    make('starbucks', 'Eating out'),
    make('uber', 'Transport'),
    make('lyft', 'Transport'),
    make('shell', 'Transport'),
    make('chevron', 'Transport'),
    make('transit', 'Transport'),
    make('netflix', 'Subscriptions'),
    make('spotify', 'Subscriptions'),
    make('comcast', 'Utilities'),
    make('telekom', 'Utilities'),
    make('electric', 'Utilities'),
    make('water utility', 'Utilities'),
    make('pharmacy', 'Health'),
    make('cvs', 'Health'),
    make('walgreens', 'Health'),
    make('amazon', 'Shopping'),
    make('target', 'Shopping'),
    make('walmart', 'Shopping'),
    make('transfer', 'Transfers'),
  ];
}
