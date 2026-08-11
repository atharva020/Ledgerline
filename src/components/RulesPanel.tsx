import { useMemo, useState } from 'react';
import { newRuleId, ruleMatches, validateRulePattern } from '../lib/rules.ts';
import type { AppState } from '../lib/storage.ts';
import type { Rule, RuleMatchType } from '../lib/types.ts';
import type { AppActions } from '../state/useAppState.ts';

interface Props {
  state: AppState;
  actions: AppActions;
  /** Optional prefill (from "Make rule" on a transaction). */
  seed?: { pattern: string; category: string } | null;
}

const MATCH_LABELS: Record<RuleMatchType, string> = {
  contains: 'contains',
  startsWith: 'starts with',
  exact: 'is exactly',
  regex: 'matches regex',
};

interface Draft {
  matchType: RuleMatchType;
  pattern: string;
  category: string;
  minAmount: string;
  maxAmount: string;
}

const EMPTY_DRAFT: Draft = {
  matchType: 'contains',
  pattern: '',
  category: '',
  minAmount: '',
  maxAmount: '',
};

/** Parse a user-facing units amount ("12.34" or "-5") into cents, '' → undefined. */
function draftAmountToCents(raw: string): number | undefined | 'invalid' {
  const s = raw.trim();
  if (s === '') return undefined;
  if (!/^-?\d+(\.\d{1,2})?$/.test(s)) return 'invalid';
  return Math.round(Number(s) * 100);
}

export function RulesPanel({ state, actions, seed = null }: Props) {
  const [draft, setDraft] = useState<Draft>(
    seed ? { ...EMPTY_DRAFT, pattern: seed.pattern, category: seed.category } : EMPTY_DRAFT,
  );
  const [draftError, setDraftError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  function buildRule(d: Draft, id: string): Rule | string {
    const patternError = validateRulePattern(d.matchType, d.pattern);
    if (patternError) return patternError;
    if (d.category.trim() === '') return 'Category cannot be empty';
    const min = draftAmountToCents(d.minAmount);
    const max = draftAmountToCents(d.maxAmount);
    if (min === 'invalid') return 'Min amount must be a number like -50 or 12.34';
    if (max === 'invalid') return 'Max amount must be a number like -50 or 12.34';
    if (min !== undefined && max !== undefined && min > max) {
      return 'Min amount must be less than or equal to max amount';
    }
    const rule: Rule = {
      id,
      matchType: d.matchType,
      pattern: d.pattern.trim(),
      category: d.category.trim(),
      enabled: true,
    };
    if (min !== undefined) rule.minAmount = min;
    if (max !== undefined) rule.maxAmount = max;
    return rule;
  }

  const preview = useMemo(() => {
    if (draft.pattern.trim() === '' || validateRulePattern(draft.matchType, draft.pattern)) {
      return null;
    }
    const min = draftAmountToCents(draft.minAmount);
    const max = draftAmountToCents(draft.maxAmount);
    if (min === 'invalid' || max === 'invalid') return null;
    const probe: Rule = {
      id: 'preview',
      matchType: draft.matchType,
      pattern: draft.pattern.trim(),
      category: 'preview',
      enabled: true,
      ...(min !== undefined ? { minAmount: min } : {}),
      ...(max !== undefined ? { maxAmount: max } : {}),
    };
    let matches = 0;
    let uncategorized = 0;
    for (const t of state.transactions) {
      if (!ruleMatches(probe, t)) continue;
      matches += 1;
      if (t.categorySource !== 'manual' && t.category === null) uncategorized += 1;
    }
    return { matches, uncategorized };
  }, [draft, state.transactions]);

  function submitDraft() {
    const result = buildRule(draft, editingId ?? newRuleId());
    if (typeof result === 'string') {
      setDraftError(result);
      return;
    }
    if (editingId) {
      const existing = state.rules.find((r) => r.id === editingId);
      actions.updateRule({ ...result, enabled: existing?.enabled ?? true });
      actions.notify('success', `Rule updated: "${result.pattern}" → ${result.category}.`);
    } else {
      actions.addRule(result);
      actions.notify('success', `Rule added: "${result.pattern}" → ${result.category}.`);
    }
    setDraft(EMPTY_DRAFT);
    setDraftError(null);
    setEditingId(null);
  }

  function startEdit(rule: Rule) {
    setEditingId(rule.id);
    setDraft({
      matchType: rule.matchType,
      pattern: rule.pattern,
      category: rule.category,
      minAmount: rule.minAmount !== undefined ? String(rule.minAmount / 100) : '',
      maxAmount: rule.maxAmount !== undefined ? String(rule.maxAmount / 100) : '',
    });
    setDraftError(null);
  }

  return (
    <section>
      <h1 className="panel-title">Categorization rules</h1>

      <div className="card">
        <h2>{editingId ? 'Edit rule' : 'Add a rule'}</h2>
        <p className="muted small">
          Rules run top to bottom; the first match wins. They apply immediately to every transaction
          that you haven't categorized by hand.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitDraft();
          }}
        >
          <div className="field-row">
            <label>
              Description
              <select
                value={draft.matchType}
                onChange={(e) => setDraft({ ...draft, matchType: e.target.value as RuleMatchType })}
              >
                {(Object.keys(MATCH_LABELS) as RuleMatchType[]).map((mt) => (
                  <option key={mt} value={mt}>
                    {MATCH_LABELS[mt]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Pattern
              <input
                type="text"
                required
                value={draft.pattern}
                placeholder="e.g. starbucks"
                onChange={(e) => setDraft({ ...draft, pattern: e.target.value })}
              />
            </label>
            <label>
              Category
              <input
                type="text"
                required
                value={draft.category}
                placeholder="e.g. Eating out"
                maxLength={40}
                onChange={(e) => setDraft({ ...draft, category: e.target.value })}
              />
            </label>
            <label>
              Min amount (optional)
              <input
                type="text"
                inputMode="decimal"
                value={draft.minAmount}
                placeholder="-100.00"
                onChange={(e) => setDraft({ ...draft, minAmount: e.target.value })}
              />
            </label>
            <label>
              Max amount (optional)
              <input
                type="text"
                inputMode="decimal"
                value={draft.maxAmount}
                placeholder="-5.00"
                onChange={(e) => setDraft({ ...draft, maxAmount: e.target.value })}
              />
            </label>
            <button className="btn" type="submit">
              {editingId ? 'Save changes' : 'Add rule'}
            </button>
            {editingId && (
              <button
                className="btn btn-secondary"
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setDraft(EMPTY_DRAFT);
                  setDraftError(null);
                }}
              >
                Cancel edit
              </button>
            )}
          </div>
          {draftError && (
            <p className="error-text" role="alert">
              {draftError}
            </p>
          )}
          {preview && (
            <p className="muted small" aria-live="polite">
              {preview.matches === 0
                ? 'This pattern matches no existing transactions.'
                : `Matches ${preview.matches} existing transaction${preview.matches === 1 ? '' : 's'}` +
                  ` (${preview.uncategorized} currently uncategorized).`}
            </p>
          )}
        </form>
      </div>

      <div className="card">
        <h2>
          Rules <span className="muted small">({state.rules.length})</span>
        </h2>
        {state.rules.length === 0 ? (
          <div className="empty-state">
            <p>
              <strong>No rules yet.</strong>
            </p>
            <p>Add one above, or use "Make rule" next to any transaction.</p>
          </div>
        ) : (
          <div>
            {state.rules.map((rule, i) => (
              <div key={rule.id} className={`rule-row${rule.enabled ? '' : ' rule-disabled'}`}>
                <span className="muted small num">{i + 1}.</span>
                <span>
                  {MATCH_LABELS[rule.matchType]}{' '}
                  <code className="rule-pattern">{rule.pattern}</code>
                  {rule.minAmount !== undefined && (
                    <span className="muted small"> min {rule.minAmount / 100}</span>
                  )}
                  {rule.maxAmount !== undefined && (
                    <span className="muted small"> max {rule.maxAmount / 100}</span>
                  )}
                  {' → '}
                  <span className="badge">{rule.category}</span>
                </span>
                <span className="spacer" />
                <button
                  className="btn btn-secondary btn-small btn-icon"
                  aria-label={`Move rule ${i + 1} up`}
                  disabled={i === 0}
                  onClick={() => actions.moveRule(rule.id, -1)}
                >
                  ↑
                </button>
                <button
                  className="btn btn-secondary btn-small btn-icon"
                  aria-label={`Move rule ${i + 1} down`}
                  disabled={i === state.rules.length - 1}
                  onClick={() => actions.moveRule(rule.id, 1)}
                >
                  ↓
                </button>
                <button
                  className="btn btn-secondary btn-small"
                  onClick={() => actions.updateRule({ ...rule, enabled: !rule.enabled })}
                >
                  {rule.enabled ? 'Disable' : 'Enable'}
                </button>
                <button className="btn btn-secondary btn-small" onClick={() => startEdit(rule)}>
                  Edit
                </button>
                <button
                  className="btn btn-danger btn-small"
                  onClick={() => {
                    actions.deleteRule(rule.id);
                    actions.notify('success', `Rule deleted: "${rule.pattern}".`);
                  }}
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
