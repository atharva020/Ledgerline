import { useEffect, useState } from 'react';
import { DashboardPanel } from './components/DashboardPanel.tsx';
import { ImportPanel } from './components/ImportPanel.tsx';
import { RulesPanel } from './components/RulesPanel.tsx';
import { SettingsPanel } from './components/SettingsPanel.tsx';
import { TransactionsPanel } from './components/TransactionsPanel.tsx';
import { useAppState } from './state/useAppState.ts';

const TABS = ['Dashboard', 'Transactions', 'Rules', 'Import', 'Settings'] as const;
type Tab = (typeof TABS)[number];

export interface RuleSeed {
  pattern: string;
  category: string;
}

export function App() {
  const { state, loadError, notices, actions } = useAppState();
  const [tab, setTab] = useState<Tab>(state.transactions.length === 0 ? 'Import' : 'Dashboard');
  const [ruleSeed, setRuleSeed] = useState<RuleSeed | null>(null);

  function switchTab(next: Tab) {
    if (next !== 'Rules') setRuleSeed(null);
    setTab(next);
  }

  useEffect(() => {
    document.title = `Ledgerline — ${tab}`;
  }, [tab]);

  return (
    <div className="app">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="topbar">
        <a className="wordmark" href="/promo.html" title="About Ledgerline">
          Ledgerline<span>your statements, your machine</span>
        </a>
        <nav className="tabs" role="tablist" aria-label="Sections">
          {TABS.map((t) => (
            <button
              key={t}
              role="tab"
              id={`tab-${t}`}
              aria-selected={tab === t}
              aria-controls={`panel-${t}`}
              className="tab"
              onClick={() => switchTab(t)}
            >
              {t}
            </button>
          ))}
        </nav>
      </header>

      <main className="content" id="main">
        {loadError && (
          <div className="banner-error" role="alert">
            <span>
              Your saved data could not be loaded: {loadError}. Nothing has been overwritten. You
              can keep using the app (changes will not be saved), or reset storage to start fresh.
            </span>
            <button
              className="btn btn-danger btn-small"
              onClick={() => {
                if (window.confirm('Reset storage? The unreadable saved data will be deleted.')) {
                  actions.wipe();
                }
              }}
            >
              Reset storage
            </button>
          </div>
        )}

        <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
          {tab === 'Dashboard' && (
            <DashboardPanel state={state} actions={actions} onGoToImport={() => setTab('Import')} />
          )}
          {tab === 'Transactions' && (
            <TransactionsPanel
              state={state}
              actions={actions}
              onMakeRule={(seed) => {
                setRuleSeed(seed);
                setTab('Rules');
              }}
            />
          )}
          {tab === 'Rules' && <RulesPanel state={state} actions={actions} seed={ruleSeed} />}
          {tab === 'Import' && (
            <ImportPanel actions={actions} onImported={() => setTab('Transactions')} />
          )}
          {tab === 'Settings' && <SettingsPanel state={state} actions={actions} />}
        </div>
      </main>

      <div className="notices" aria-live="polite">
        {notices.map((n) => (
          <div key={n.id} className={`notice notice-${n.kind}`}>
            <span>{n.text}</span>
            <button aria-label="Dismiss notification" onClick={() => actions.dismissNotice(n.id)}>
              ×
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
