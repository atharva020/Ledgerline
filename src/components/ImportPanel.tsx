import { useMemo, useRef, useState } from 'react';
import { formatCents } from '../lib/aggregate.ts';
import { FIXTURE_US_COMMA } from '../lib/csv/fixtures.ts';
import { inferMapping, InferenceError } from '../lib/csv/infer.ts';
import { CsvError, parseCsvAuto } from '../lib/csv/parse.ts';
import { rowsToTransactions, type ImportMapping } from '../lib/importer.ts';
import type { AppActions } from '../state/useAppState.ts';
import type { DateOrder } from '../lib/types.ts';

interface Staged {
  fileName: string;
  rows: string[][];
  columnLabels: string[];
  mapping: ImportMapping;
  account: string;
}

interface Props {
  actions: AppActions;
  onImported: () => void;
}

const MAX_FILE_BYTES = 10 * 1024 * 1024;

interface QueuedFile {
  fileName: string;
  text: string;
}

export function ImportPanel({ actions, onImported }: Props) {
  const [staged, setStaged] = useState<Staged | null>(null);
  const [queue, setQueue] = useState<QueuedFile[]>([]);
  const [queueTotal, setQueueTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  // Whether any file in the current batch actually added transactions.
  const batchAdded = useRef(false);

  async function stageFiles(files: File[]) {
    setError(null);
    setReading(true);
    const readable: QueuedFile[] = [];
    const problems: string[] = [];
    for (const file of files) {
      if (file.size > MAX_FILE_BYTES) {
        problems.push(
          `"${file.name}" is ${(file.size / 1024 / 1024).toFixed(1)} MB — max is 10 MB`,
        );
        continue;
      }
      try {
        readable.push({ fileName: file.name, text: await file.text() });
      } catch (e) {
        problems.push(
          `"${file.name}" could not be read${e instanceof Error ? `: ${e.message}` : ''}`,
        );
      }
    }
    setReading(false);
    if (problems.length > 0) {
      setError(problems.join('. ') + '.');
    }
    if (readable.length === 0) return;
    setQueueTotal(readable.length);
    advanceQueue(readable, readable.length);
  }

  /** Stage the first parseable file in the queue; report the ones that fail. */
  function advanceQueue(pending: QueuedFile[], total: number) {
    const problems: string[] = [];
    let rest = pending;
    while (rest.length > 0) {
      const next = rest[0] as QueuedFile;
      rest = rest.slice(1);
      try {
        const { rows } = parseCsvAuto(next.text);
        const inferred = inferMapping(rows);
        setStaged({
          fileName: next.fileName,
          rows,
          columnLabels: inferred.columnLabels,
          mapping: inferred,
          account: next.fileName.replace(/\.\w+$/, ''),
        });
        setQueue(rest);
        if (problems.length > 0) {
          actions.notify('error', `Could not import ${problems.join('; ')}.`);
        }
        return;
      } catch (e) {
        const reason =
          e instanceof CsvError || e instanceof InferenceError ? e.message : 'unexpected error';
        problems.push(`"${next.fileName}" (${reason})`);
      }
    }
    setStaged(null);
    setQueue([]);
    setQueueTotal(0);
    if (problems.length > 0) {
      const message = `Could not import ${problems.join('; ')}.`;
      // When nothing was staged show the error inline; otherwise as a notice.
      if (total === problems.length) {
        setError(message);
      } else {
        actions.notify('error', message);
      }
    }
  }

  const preview = useMemo(() => {
    if (!staged) return null;
    return rowsToTransactions(staged.rows, staged.mapping, staged.account.trim() || 'unnamed');
  }, [staged]);

  function confirmImport() {
    if (!staged || !preview) return;
    if (preview.transactions.length === 0) {
      actions.notify('error', 'No rows could be parsed with this mapping — nothing to import.');
      return;
    }
    const summary = actions.importTransactions(preview.transactions);
    const parts = [`Imported ${summary.added} transaction${summary.added === 1 ? '' : 's'}`];
    if (summary.skippedDuplicates > 0) {
      parts.push(
        `skipped ${summary.skippedDuplicates} duplicate${summary.skippedDuplicates === 1 ? '' : 's'}`,
      );
    }
    if (preview.issues.length > 0) {
      parts.push(
        `${preview.issues.length} row${preview.issues.length === 1 ? '' : 's'} could not be parsed`,
      );
    }
    actions.notify(summary.added > 0 ? 'success' : 'error', parts.join(', ') + '.');
    if (summary.added > 0) batchAdded.current = true;
    if (queue.length > 0) {
      advanceQueue(queue, queueTotal);
      return;
    }
    setStaged(null);
    setQueueTotal(0);
    if (batchAdded.current) onImported();
    batchAdded.current = false;
  }

  function cancelStaged() {
    if (queue.length > 0) {
      advanceQueue(queue, queueTotal);
      return;
    }
    setStaged(null);
    setQueueTotal(0);
    if (batchAdded.current) onImported();
    batchAdded.current = false;
  }

  function updateMapping(patch: Partial<ImportMapping>) {
    setStaged((prev) => (prev ? { ...prev, mapping: { ...prev.mapping, ...patch } } : prev));
  }

  if (!staged) {
    return (
      <section>
        <h1 className="panel-title">Import a statement</h1>
        <div
          className={`dropzone${dragOver ? ' dragover' : ''}`}
          role="button"
          tabIndex={0}
          aria-label="Choose a CSV file to import"
          onClick={() => fileInput.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInput.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const files = [...e.dataTransfer.files];
            if (files.length > 0) void stageFiles(files);
          }}
        >
          <strong>{reading ? 'Reading files…' : 'Drop CSV exports here'}</strong>
          or click to choose files — several at once is fine, they're reviewed one by one.
          Ledgerline detects each file's format automatically (delimiter, date order, amount
          convention) and you can adjust the mapping before anything is saved.
        </div>
        <input
          ref={fileInput}
          type="file"
          multiple
          accept=".csv,.txt,.tsv,text/csv,text/plain"
          className="visually-hidden"
          aria-hidden="true"
          tabIndex={-1}
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            if (files.length > 0) void stageFiles(files);
            e.target.value = '';
          }}
        />
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
        <p className="muted small" style={{ marginTop: 16 }}>
          Nothing is uploaded anywhere — the file is parsed in your browser. Want to try the app
          without real data?{' '}
          <button
            className="btn btn-secondary btn-small"
            onClick={() => {
              setQueueTotal(1);
              advanceQueue([{ fileName: 'demo-statement.csv', text: FIXTURE_US_COMMA }], 1);
            }}
          >
            Load a demo statement
          </button>
        </p>
      </section>
    );
  }

  const { mapping, columnLabels } = staged;
  const columnOptions = columnLabels.map((label, i) => (
    <option key={i} value={i}>
      {label}
    </option>
  ));

  return (
    <section>
      <h1 className="panel-title">
        Review import — {staged.fileName}
        {queueTotal > 1 ? ` (file ${queueTotal - queue.length} of ${queueTotal})` : ''}
      </h1>

      <div className="card">
        <h2>Column mapping</h2>
        <p className="muted small">
          Detected automatically from the file. Adjust anything that looks wrong; the preview below
          updates as you change it.
        </p>
        <div className="field-row">
          <label>
            Date column
            <select
              value={mapping.dateColumn}
              onChange={(e) => updateMapping({ dateColumn: Number(e.target.value) })}
            >
              {columnOptions}
            </select>
          </label>
          <label>
            Date order
            <select
              value={mapping.dateFormat}
              onChange={(e) => updateMapping({ dateFormat: e.target.value as DateOrder })}
            >
              <option value="DMY">Day / Month / Year</option>
              <option value="MDY">Month / Day / Year</option>
              <option value="YMD">Year / Month / Day</option>
            </select>
          </label>
          <label>
            Description column
            <select
              value={mapping.descriptionColumn}
              onChange={(e) => updateMapping({ descriptionColumn: Number(e.target.value) })}
            >
              {columnOptions}
            </select>
          </label>
          <label>
            Decimal style
            <select
              value={mapping.decimalStyle}
              onChange={(e) => updateMapping({ decimalStyle: e.target.value as 'dot' | 'comma' })}
            >
              <option value="dot">1,234.56</option>
              <option value="comma">1.234,56</option>
            </select>
          </label>
        </div>
        <div className="field-row">
          <label>
            Amount convention
            <select
              value={mapping.amount.kind}
              onChange={(e) => {
                if (e.target.value === 'signed') {
                  updateMapping({ amount: { kind: 'signed', column: 0 } });
                } else {
                  updateMapping({
                    amount: { kind: 'debitCredit', debitColumn: 0, creditColumn: 1 },
                  });
                }
              }}
            >
              <option value="signed">One signed amount column</option>
              <option value="debitCredit">Separate debit / credit columns</option>
            </select>
          </label>
          {mapping.amount.kind === 'signed' ? (
            <label>
              Amount column
              <select
                value={mapping.amount.column}
                onChange={(e) =>
                  updateMapping({ amount: { kind: 'signed', column: Number(e.target.value) } })
                }
              >
                {columnOptions}
              </select>
            </label>
          ) : (
            <>
              <label>
                Debit (money out)
                <select
                  value={mapping.amount.debitColumn}
                  onChange={(e) =>
                    updateMapping({
                      amount: {
                        kind: 'debitCredit',
                        debitColumn: Number(e.target.value),
                        creditColumn:
                          mapping.amount.kind === 'debitCredit' ? mapping.amount.creditColumn : 0,
                      },
                    })
                  }
                >
                  {columnOptions}
                </select>
              </label>
              <label>
                Credit (money in)
                <select
                  value={mapping.amount.creditColumn}
                  onChange={(e) =>
                    updateMapping({
                      amount: {
                        kind: 'debitCredit',
                        debitColumn:
                          mapping.amount.kind === 'debitCredit' ? mapping.amount.debitColumn : 0,
                        creditColumn: Number(e.target.value),
                      },
                    })
                  }
                >
                  {columnOptions}
                </select>
              </label>
            </>
          )}
          <label>
            <span>
              First row is a header{' '}
              <input
                type="checkbox"
                checked={mapping.hasHeader}
                onChange={(e) => updateMapping({ hasHeader: e.target.checked })}
              />
            </span>
          </label>
          <label>
            Account label
            <input
              type="text"
              value={staged.account}
              maxLength={60}
              onChange={(e) =>
                setStaged((prev) => (prev ? { ...prev, account: e.target.value } : prev))
              }
            />
          </label>
        </div>
      </div>

      <div className="card">
        <h2>
          Preview{' '}
          <span className="muted small">
            ({preview?.transactions.length ?? 0} parseable row
            {preview?.transactions.length === 1 ? '' : 's'}
            {preview && preview.issues.length > 0 ? `, ${preview.issues.length} with problems` : ''}
            )
          </span>
        </h2>
        {preview && preview.transactions.length > 0 ? (
          <div className="table-scroll">
            <table className="ledger">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Description</th>
                  <th scope="col" className="num">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {preview.transactions.slice(0, 8).map((t) => (
                  <tr key={t.id}>
                    <td className="date-cell">{t.date}</td>
                    <td>{t.description}</td>
                    <td className={`num ${t.amount < 0 ? 'debit' : 'credit'}`}>
                      {formatCents(t.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {preview.transactions.length > 8 && (
              <p className="muted small">…and {preview.transactions.length - 8} more.</p>
            )}
          </div>
        ) : (
          <p className="error-text" role="alert">
            No rows can be parsed with the current mapping. Check the date order and amount column
            choices above.
          </p>
        )}
        {preview && preview.issues.length > 0 && (
          <>
            <h3>Rows that will be skipped</h3>
            <ul className="muted small">
              {preview.issues.slice(0, 5).map((issue) => (
                <li key={issue.rowIndex}>
                  Row {issue.rowIndex + 1}: {issue.reason}
                </li>
              ))}
              {preview.issues.length > 5 && <li>…and {preview.issues.length - 5} more.</li>}
            </ul>
          </>
        )}
      </div>

      <div className="field-row">
        <button
          className="btn"
          onClick={confirmImport}
          disabled={!preview || preview.transactions.length === 0}
        >
          Import {preview?.transactions.length ?? 0} transactions
        </button>
        <button className="btn btn-secondary" onClick={cancelStaged}>
          {queue.length > 0 ? 'Skip this file' : 'Cancel'}
        </button>
      </div>
    </section>
  );
}
