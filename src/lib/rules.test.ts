import { describe, expect, it } from 'vitest';
import {
  applyRules,
  defaultRules,
  firstMatchingRule,
  newRuleId,
  ruleMatches,
  validateRulePattern,
} from './rules.ts';
import type { Rule, Transaction } from './types.ts';

function tx(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: 'x',
    date: '2024-01-01',
    description: 'STARBUCKS #123',
    amount: -450,
    account: 'test',
    category: null,
    categorySource: null,
    ...overrides,
  };
}

function rule(overrides: Partial<Rule> = {}): Rule {
  return {
    id: 'r1',
    matchType: 'contains',
    pattern: 'starbucks',
    category: 'Eating out',
    enabled: true,
    ...overrides,
  };
}

describe('ruleMatches', () => {
  it('contains is case-insensitive', () => {
    expect(ruleMatches(rule(), tx())).toBe(true);
    expect(ruleMatches(rule({ pattern: 'STARBUCKS' }), tx())).toBe(true);
    expect(ruleMatches(rule({ pattern: 'dunkin' }), tx())).toBe(false);
  });

  it('startsWith and exact work', () => {
    expect(ruleMatches(rule({ matchType: 'startsWith', pattern: 'star' }), tx())).toBe(true);
    expect(ruleMatches(rule({ matchType: 'startsWith', pattern: 'bucks' }), tx())).toBe(false);
    expect(ruleMatches(rule({ matchType: 'exact', pattern: 'starbucks #123' }), tx())).toBe(true);
    expect(ruleMatches(rule({ matchType: 'exact', pattern: 'starbucks' }), tx())).toBe(false);
  });

  it('regex matches case-insensitively and invalid regex never matches', () => {
    expect(ruleMatches(rule({ matchType: 'regex', pattern: 'star.*#\\d+' }), tx())).toBe(true);
    expect(ruleMatches(rule({ matchType: 'regex', pattern: '(' }), tx())).toBe(false);
  });

  it('respects amount bounds (signed cents, inclusive)', () => {
    expect(ruleMatches(rule({ minAmount: -500, maxAmount: -100 }), tx({ amount: -450 }))).toBe(
      true,
    );
    expect(ruleMatches(rule({ minAmount: -400 }), tx({ amount: -450 }))).toBe(false);
    expect(ruleMatches(rule({ maxAmount: -500 }), tx({ amount: -450 }))).toBe(false);
  });

  it('disabled rules never match', () => {
    expect(ruleMatches(rule({ enabled: false }), tx())).toBe(false);
  });
});

describe('firstMatchingRule', () => {
  it('returns the first match in order', () => {
    const r1 = rule({ id: 'a', pattern: 'star', category: 'A' });
    const r2 = rule({ id: 'b', pattern: 'starbucks', category: 'B' });
    expect(firstMatchingRule([r1, r2], tx())?.id).toBe('a');
    expect(firstMatchingRule([r2, r1], tx())?.id).toBe('b');
  });
});

describe('applyRules', () => {
  it('categorizes matching transactions and counts changes', () => {
    const { transactions, changed } = applyRules([tx()], [rule()]);
    expect(changed).toBe(1);
    expect(transactions[0]).toMatchObject({ category: 'Eating out', categorySource: 'rule' });
  });

  it('never touches manual categorizations', () => {
    const manual = tx({ category: 'Treats', categorySource: 'manual' });
    const { transactions, changed } = applyRules([manual], [rule()]);
    expect(changed).toBe(0);
    expect(transactions[0]).toMatchObject({ category: 'Treats', categorySource: 'manual' });
  });

  it('removes rule-assigned categories when the rule no longer matches', () => {
    const categorized = tx({ category: 'Eating out', categorySource: 'rule' });
    const { transactions } = applyRules([categorized], []);
    expect(transactions[0]).toMatchObject({ category: null, categorySource: null });
  });

  it('returns the same array reference when nothing changed', () => {
    const input = [tx({ category: 'Eating out', categorySource: 'rule' })];
    const { transactions, changed } = applyRules(input, [rule()]);
    expect(changed).toBe(0);
    expect(transactions).toBe(input);
  });
});

describe('validateRulePattern', () => {
  it('rejects empty patterns and invalid regexes', () => {
    expect(validateRulePattern('contains', '  ')).toMatch(/empty/);
    expect(validateRulePattern('regex', '(')).toMatch(/Invalid regular expression/);
    expect(validateRulePattern('regex', 'a+b')).toBeNull();
    expect(validateRulePattern('contains', 'coffee')).toBeNull();
  });
});

describe('defaultRules / newRuleId', () => {
  it('default rules are valid and have unique ids', () => {
    const rules = defaultRules();
    expect(rules.length).toBeGreaterThan(10);
    const ids = new Set(rules.map((r) => r.id));
    expect(ids.size).toBe(rules.length);
    for (const r of rules) {
      expect(validateRulePattern(r.matchType, r.pattern)).toBeNull();
    }
  });

  it('newRuleId produces distinct ids in a tight loop', () => {
    const ids = new Set(Array.from({ length: 100 }, () => newRuleId()));
    expect(ids.size).toBe(100);
  });
});
