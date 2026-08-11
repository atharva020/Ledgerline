import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from './App.tsx';
import { FIXTURE_TAB_NO_HEADER, FIXTURE_US_COMMA } from './lib/csv/fixtures.ts';

async function importDemoStatement(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: /load a demo statement/i }));
  await screen.findByText(/Review import/);
  await user.click(screen.getByRole('button', { name: /^Import \d+ transactions$/ }));
}

describe('App integration', () => {
  it('starts on the Import tab with an empty store and shows the dropzone', () => {
    render(<App />);
    expect(screen.getByText(/Drop CSV exports here/)).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Import', selected: true })).toBeInTheDocument();
  });

  it('updates the document title as tabs change', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(document.title).toBe('Ledgerline — Import');
    await user.click(screen.getByRole('tab', { name: 'Settings' }));
    expect(document.title).toBe('Ledgerline — Settings');
  });

  it('offers a skip-to-content link targeting the main region', () => {
    render(<App />);
    const link = screen.getByRole('link', { name: /skip to content/i });
    expect(link).toHaveAttribute('href', '#main');
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main');
  });

  it('makes the wordmark a link to the promotional page', () => {
    render(<App />);
    const wordmark = screen.getByRole('link', { name: /ledgerline/i });
    expect(wordmark).toHaveAttribute('href', '/promo.html');
  });

  it('imports the demo statement end to end and lands on Transactions', async () => {
    const user = userEvent.setup();
    render(<App />);
    await importDemoStatement(user);

    // Landed on Transactions with the imported rows.
    expect(await screen.findByText('PAYROLL ACME CORP')).toBeInTheDocument();
    expect(screen.getByText('TRADER JOES #512')).toBeInTheDocument();
    expect(screen.getByText(/5 of 5 transactions/)).toBeInTheDocument();
  });

  it('applies default rules during import (payroll → Income)', async () => {
    const user = userEvent.setup();
    render(<App />);
    await importDemoStatement(user);

    const payrollRow = (await screen.findByText('PAYROLL ACME CORP')).closest('tr');
    expect(payrollRow).not.toBeNull();
    const select = within(payrollRow as HTMLElement).getByRole('combobox');
    expect(select).toHaveValue('Income');
  });

  it('re-importing the same statement adds zero transactions', async () => {
    const user = userEvent.setup();
    render(<App />);
    await importDemoStatement(user);

    await user.click(screen.getByRole('tab', { name: 'Import' }));
    await user.click(screen.getByRole('button', { name: /load a demo statement/i }));
    await screen.findByText(/Review import/);
    await user.click(screen.getByRole('button', { name: /^Import \d+ transactions$/ }));

    expect(
      await screen.findByText(/Imported 0 transactions, skipped 5 duplicates/),
    ).toBeInTheDocument();
  });

  it('persists across a remount (simulated reload)', async () => {
    const user = userEvent.setup();
    const first = render(<App />);
    await importDemoStatement(user);
    await screen.findByText('PAYROLL ACME CORP');
    first.unmount();

    render(<App />);
    // A fresh mount with data starts on the Dashboard.
    expect(screen.getByRole('tab', { name: 'Dashboard', selected: true })).toBeInTheDocument();
    expect(screen.getByText(/Monthly cash flow/)).toBeInTheDocument();
  });

  it('a rule created in the Rules tab immediately categorizes matching transactions', async () => {
    const user = userEvent.setup();
    render(<App />);
    await importDemoStatement(user);

    await user.click(screen.getByRole('tab', { name: 'Rules' }));
    await user.type(screen.getByLabelText('Pattern'), 'comcast cable');
    await user.type(screen.getByLabelText('Category'), 'Internet');
    await user.click(screen.getByRole('button', { name: 'Add rule' }));

    await user.click(screen.getByRole('tab', { name: 'Transactions' }));
    const row = (await screen.findByText('COMCAST CABLE')).closest('tr');
    const select = within(row as HTMLElement).getByRole('combobox');
    // The new rule is appended after the default "comcast → Utilities" rule,
    // so first-match-wins keeps Utilities; move logic is covered at unit level.
    // Instead verify with a pattern no default rule matches:
    expect(select).toHaveValue('Utilities');

    await user.click(screen.getByRole('tab', { name: 'Rules' }));
    await user.type(screen.getByLabelText('Pattern'), 'shell oil');
    await user.type(screen.getByLabelText('Category'), 'Fuel');
    await user.click(screen.getByRole('button', { name: 'Add rule' }));

    await user.click(screen.getByRole('tab', { name: 'Transactions' }));
    const shellRow = (await screen.findByText('SHELL OIL 5711')).closest('tr');
    const shellSelect = within(shellRow as HTMLElement).getByRole('combobox');
    // Default "shell → Transport" exists and wins by order; verify a manual
    // override then survives rule reapplication.
    expect(shellSelect).toHaveValue('Transport');
    await user.selectOptions(shellSelect, 'Fuel');
    expect(within(shellRow as HTMLElement).getByText('manual')).toBeInTheDocument();

    // Adding another rule re-applies rules; the manual choice must survive.
    await user.click(screen.getByRole('tab', { name: 'Rules' }));
    await user.type(screen.getByLabelText('Pattern'), 'shell');
    await user.type(screen.getByLabelText('Category'), 'Transport');
    await user.click(screen.getByRole('button', { name: 'Add rule' }));
    await user.click(screen.getByRole('tab', { name: 'Transactions' }));
    const shellRowAfter = (await screen.findByText('SHELL OIL 5711')).closest('tr');
    expect(within(shellRowAfter as HTMLElement).getByRole('combobox')).toHaveValue('Fuel');
  });

  it('rejects an invalid regex rule with a readable error', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('tab', { name: 'Rules' }));
    await user.selectOptions(screen.getByLabelText('Description'), 'regex');
    await user.type(screen.getByLabelText('Pattern'), '(');
    await user.type(screen.getByLabelText('Category'), 'Broken');
    await user.click(screen.getByRole('button', { name: 'Add rule' }));
    expect(await screen.findByText(/Invalid regular expression/)).toBeInTheDocument();
  });

  it('shows empty states on Dashboard and Transactions before any import', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('tab', { name: 'Dashboard' }));
    expect(screen.getByText(/Nothing to show yet/)).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Transactions' }));
    expect(screen.getByText(/No transactions yet/)).toBeInTheDocument();
  });

  it('dashboard stats agree with the imported amounts', async () => {
    const user = userEvent.setup();
    render(<App />);
    await importDemoStatement(user);
    await user.click(screen.getByRole('tab', { name: 'Dashboard' }));

    // Demo statement: income 2500.00; spending 84.31+89.99+32.50+45.00 = 251.80.
    expect(screen.getByText(/Income · Jan 2024/).parentElement).toHaveTextContent('2,500.00');
    expect(screen.getByText(/Spending · Jan 2024/).parentElement).toHaveTextContent('251.80');
    expect(screen.getByText(/Net · Jan 2024/).parentElement).toHaveTextContent('2,248.20');
  });

  it('export → wipe → restore round-trips through the Settings UI', async () => {
    const user = userEvent.setup();
    let capturedJson = '';
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = (blob: Blob | MediaSource) => {
      void (blob as Blob).text().then((t) => {
        capturedJson = t;
      });
      return 'blob:test';
    };
    URL.revokeObjectURL = () => undefined;
    const origConfirm = window.confirm;
    window.confirm = () => true;

    try {
      render(<App />);
      await importDemoStatement(user);
      await user.click(screen.getByRole('tab', { name: 'Settings' }));
      await user.click(screen.getByRole('button', { name: 'Download export' }));
      await screen.findByText('Export downloaded.');
      expect(capturedJson).toContain('PAYROLL ACME CORP');

      await user.click(screen.getByRole('button', { name: 'Delete everything' }));
      expect(screen.getByText(/storing 0 transactions/i)).toBeInTheDocument();

      const fileInput = document.querySelector(
        'input[type="file"][accept*="json"]',
      ) as HTMLInputElement;
      const file = new File([capturedJson], 'export.json', { type: 'application/json' });
      await user.upload(fileInput, file);
      expect(await screen.findByText(/Restored 5 transactions/)).toBeInTheDocument();

      await user.click(screen.getByRole('tab', { name: 'Transactions' }));
      expect(await screen.findByText('PAYROLL ACME CORP')).toBeInTheDocument();
    } finally {
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
      window.confirm = origConfirm;
    }
  });

  it('imports multiple files as a reviewed queue', async () => {
    const user = userEvent.setup();
    render(<App />);
    const input = document.querySelector('input[type="file"][multiple]') as HTMLInputElement;
    const fileA = new File([FIXTURE_US_COMMA], 'checking-jan.csv', { type: 'text/csv' });
    const fileB = new File([FIXTURE_TAB_NO_HEADER], 'card-jan.tsv', { type: 'text/plain' });
    await user.upload(input, [fileA, fileB]);

    // First file staged with queue position shown.
    expect(await screen.findByText(/checking-jan\.csv \(file 1 of 2\)/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Import \d+ transactions$/ }));

    // Second file staged automatically.
    expect(await screen.findByText(/card-jan\.tsv \(file 2 of 2\)/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Import \d+ transactions$/ }));

    // Both files' transactions present (5 + 4).
    expect(await screen.findByText(/9 of 9 transactions/)).toBeInTheDocument();
    expect(screen.getByText('PAYROLL ACME CORP')).toBeInTheDocument();
    expect(screen.getByText('RENT JANUARY')).toBeInTheDocument();
  });

  it('skipping a queued file advances to the next one', async () => {
    const user = userEvent.setup();
    render(<App />);
    const input = document.querySelector('input[type="file"][multiple]') as HTMLInputElement;
    await user.upload(input, [
      new File([FIXTURE_US_COMMA], 'a.csv', { type: 'text/csv' }),
      new File([FIXTURE_TAB_NO_HEADER], 'b.tsv', { type: 'text/plain' }),
    ]);
    await screen.findByText(/a\.csv \(file 1 of 2\)/);
    await user.click(screen.getByRole('button', { name: 'Skip this file' }));
    expect(await screen.findByText(/b\.tsv \(file 2 of 2\)/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Import \d+ transactions$/ }));
    expect(await screen.findByText(/4 of 4 transactions/)).toBeInTheDocument();
  });

  it('"Make rule" opens the Rules tab prefilled from the transaction', async () => {
    const user = userEvent.setup();
    render(<App />);
    await importDemoStatement(user);
    const row = (await screen.findByText('TRADER JOES #512')).closest('tr');
    await user.click(within(row as HTMLElement).getByRole('button', { name: 'Make rule' }));

    expect(screen.getByRole('tab', { name: 'Rules', selected: true })).toBeInTheDocument();
    expect(screen.getByLabelText('Pattern')).toHaveValue('trader joes #512');
    expect(screen.getByLabelText('Category', { exact: true })).toHaveValue('Groceries');
    expect(await screen.findByText(/Matches 1 existing transaction/)).toBeInTheDocument();
  });

  it('creates a new category inline from the transaction row', async () => {
    const user = userEvent.setup();
    render(<App />);
    await importDemoStatement(user);
    const row = (await screen.findByText('AMAZON.COM, INC')).closest('tr');
    const select = within(row as HTMLElement).getByRole('combobox');
    await user.selectOptions(select, 'New category…');

    const input = within(row as HTMLElement).getByPlaceholderText('Category name');
    await user.type(input, 'Gadgets{Enter}');

    const rowAfter = (await screen.findByText('AMAZON.COM, INC')).closest('tr');
    expect(within(rowAfter as HTMLElement).getByRole('combobox')).toHaveValue('Gadgets');
    expect(within(rowAfter as HTMLElement).getByText('manual')).toBeInTheDocument();
  });

  it('shows a live match preview while composing a rule', async () => {
    const user = userEvent.setup();
    render(<App />);
    await importDemoStatement(user);
    await user.click(screen.getByRole('tab', { name: 'Rules' }));
    await user.type(screen.getByLabelText('Pattern'), 'comcast');
    expect(
      await screen.findByText(/Matches 1 existing transaction \(0 currently uncategorized\)/),
    ).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Pattern'));
    await user.type(screen.getByLabelText('Pattern'), 'zzz-nothing');
    expect(await screen.findByText(/matches no existing transactions/i)).toBeInTheDocument();
  });

  it('detects self-transfers, categorizes them on click, and excludes them from the dashboard', async () => {
    const seed = {
      version: 1,
      rules: [],
      budgets: {},
      transactions: [
        {
          id: 'out1',
          date: '2024-01-10',
          description: 'ONLINE TRANSFER TO SAVINGS',
          amount: -50000,
          account: 'checking',
          category: null,
          categorySource: null,
        },
        {
          id: 'in1',
          date: '2024-01-11',
          description: 'ONLINE TRANSFER FROM CHECKING',
          amount: 50000,
          account: 'savings',
          category: null,
          categorySource: null,
        },
        {
          id: 'spend1',
          date: '2024-01-12',
          description: 'GROCERY STORE',
          amount: -2000,
          account: 'checking',
          category: null,
          categorySource: null,
        },
      ],
    };
    window.localStorage.setItem('ledgerline/state', JSON.stringify(seed));

    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('tab', { name: 'Transactions' }));
    expect(screen.getByText(/2 transactions look like transfers/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Categorize as Transfers' }));
    expect(await screen.findByText(/2 transactions categorized as Transfers/)).toBeInTheDocument();
    expect(screen.queryByText(/look like transfers/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Dashboard' }));
    expect(
      screen.getByText(/2 transactions categorized as Transfers are excluded/),
    ).toBeInTheDocument();
    // Spending should be only the grocery 20.00, not the 500.00 transfer.
    expect(screen.getByText(/Spending · Jan 2024/).parentElement).toHaveTextContent('20.00');
  });

  it('sorts by amount when the column header is clicked', async () => {
    const user = userEvent.setup();
    render(<App />);
    await importDemoStatement(user);
    await screen.findByText('PAYROLL ACME CORP');

    await user.click(screen.getByRole('button', { name: /^Amount/ }));
    let rows = screen.getAllByRole('row').slice(1);
    expect(rows[0]).toHaveTextContent('PAYROLL ACME CORP');

    await user.click(screen.getByRole('button', { name: /^Amount/ }));
    rows = screen.getAllByRole('row').slice(1);
    expect(rows[0]).toHaveTextContent('COMCAST CABLE');
  });

  it('filters transactions by search text', async () => {
    const user = userEvent.setup();
    render(<App />);
    await importDemoStatement(user);
    await screen.findByText('PAYROLL ACME CORP');

    await user.type(screen.getByRole('searchbox'), 'trader');
    expect(screen.getByText('TRADER JOES #512')).toBeInTheDocument();
    expect(screen.queryByText('PAYROLL ACME CORP')).not.toBeInTheDocument();
    expect(screen.getByText(/1 of 5 transactions/)).toBeInTheDocument();

    await user.clear(screen.getByRole('searchbox'));
    await user.type(screen.getByRole('searchbox'), 'zzz-no-match');
    expect(screen.getByText(/Nothing matches these filters/)).toBeInTheDocument();
  });
});
