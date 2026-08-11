import { useRef } from 'react';
import { transactionsToCsv } from '../lib/exportCsv.ts';
import { StorageError, exportStateJson, importStateJson, type AppState } from '../lib/storage.ts';
import type { AppActions } from '../state/useAppState.ts';

interface Props {
  state: AppState;
  actions: AppActions;
}

export function SettingsPanel({ state, actions }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);

  function downloadBlob(content: string, mimeType: string, fileName: string) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function downloadExport() {
    const today = new Date().toISOString().slice(0, 10);
    downloadBlob(exportStateJson(state), 'application/json', `ledgerline-export-${today}.json`);
    actions.notify('success', 'Export downloaded.');
  }

  function downloadCsv() {
    const today = new Date().toISOString().slice(0, 10);
    downloadBlob(transactionsToCsv(state.transactions), 'text/csv', `ledgerline-${today}.csv`);
    actions.notify('success', 'CSV downloaded.');
  }

  async function handleImportFile(file: File) {
    try {
      const text = await file.text();
      const next = importStateJson(text);
      const ok = window.confirm(
        `Replace current data (${state.transactions.length} transactions, ${state.rules.length} rules) ` +
          `with this export (${next.transactions.length} transactions, ${next.rules.length} rules)?`,
      );
      if (!ok) return;
      actions.replaceState(next);
      actions.notify(
        'success',
        `Restored ${next.transactions.length} transactions and ${next.rules.length} rules.`,
      );
    } catch (e) {
      actions.notify('error', e instanceof StorageError ? e.message : 'Could not read that file.');
    }
  }

  return (
    <section>
      <h1 className="panel-title">Settings</h1>

      <div className="card">
        <h2>Your data</h2>
        <p className="muted small">
          Everything lives in this browser's local storage — nothing is sent anywhere. Currently
          storing {state.transactions.length} transaction
          {state.transactions.length === 1 ? '' : 's'} and {state.rules.length} rule
          {state.rules.length === 1 ? '' : 's'}.
        </p>
      </div>

      <div className="card">
        <h2>Back up</h2>
        <p className="muted small">
          Download a JSON snapshot of all transactions, categories, and rules. Restore it here on
          any machine.
        </p>
        <div className="field-row">
          <button className="btn" onClick={downloadExport}>
            Download export
          </button>
          <button className="btn btn-secondary" onClick={() => fileInput.current?.click()}>
            Restore from export…
          </button>
          <button
            className="btn btn-secondary"
            onClick={downloadCsv}
            disabled={state.transactions.length === 0}
            title={
              state.transactions.length === 0
                ? 'Import some transactions first'
                : 'Download the categorized ledger as CSV'
            }
          >
            Download ledger as CSV
          </button>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            className="visually-hidden"
            aria-hidden="true"
            tabIndex={-1}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleImportFile(file);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      <div className="card">
        <h2>Start over</h2>
        <p className="muted small">
          Deletes all transactions and restores the default rule set. This cannot be undone —
          download an export first if you might want the data back.
        </p>
        <button
          className="btn btn-danger"
          onClick={() => {
            if (
              window.confirm(
                `Delete all ${state.transactions.length} transactions and reset rules to defaults?`,
              )
            ) {
              actions.wipe();
              actions.notify('success', 'All data deleted. Rules reset to defaults.');
            }
          }}
        >
          Delete everything
        </button>
      </div>
    </section>
  );
}
