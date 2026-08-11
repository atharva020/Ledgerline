/**
 * Browser smoke test: builds nothing, expects `npm run build` to have run.
 * Serves dist/ with `vite preview`, drives a real Chromium through the main
 * user journey, fails on any console error or uncaught page error, and writes
 * screenshots to scripts/screenshots/ for visual review.
 *
 * Run with: npm run e2e
 */
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const PORT = 4199;
const BASE = `http://localhost:${PORT}`;
const SHOT_DIR = new URL('./screenshots/', import.meta.url).pathname;

function fail(message) {
  console.error(`FAIL: ${message}`);
  process.exitCode = 1;
}

async function waitForServer(url, attempts = 50) {
  for (let i = 0; i < attempts; i += 1) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Server not up yet; retry.
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Preview server did not start at ${url}`);
}

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], {
  stdio: 'ignore',
});

let browser;
try {
  await waitForServer(BASE);
  await mkdir(SHOT_DIR, { recursive: true });
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

  const consoleErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err.message}`));

  await page.goto(BASE);
  await page.getByText('Drop a CSV export here').waitFor();
  await page.screenshot({ path: `${SHOT_DIR}01-import-empty.png` });

  // Import the demo statement.
  await page.getByRole('button', { name: /load a demo statement/i }).click();
  await page.getByText(/Review import/).waitFor();
  await page.screenshot({ path: `${SHOT_DIR}02-import-review.png` });
  await page.getByRole('button', { name: /^Import \d+ transactions$/ }).click();
  await page.getByText('PAYROLL ACME CORP').waitFor();
  await page.screenshot({ path: `${SHOT_DIR}03-transactions.png` });

  // Dashboard renders stats and charts.
  await page.getByRole('tab', { name: 'Dashboard' }).click();
  await page.getByText('Monthly cash flow').waitFor();
  const income = await page
    .getByText(/Income · /)
    .locator('..')
    .textContent();
  if (!income?.includes('2,500.00')) fail(`Dashboard income wrong: ${income}`);
  await page.screenshot({ path: `${SHOT_DIR}04-dashboard.png` });

  // Rules tab: add a rule.
  await page.getByRole('tab', { name: 'Rules' }).click();
  await page.getByLabel('Pattern').fill('comcast');
  await page.getByLabel('Category', { exact: true }).fill('Internet');
  await page.getByRole('button', { name: 'Add rule' }).click();
  await page.getByText(/Rule added/).waitFor();
  await page.screenshot({ path: `${SHOT_DIR}05-rules.png` });

  // Settings renders.
  await page.getByRole('tab', { name: 'Settings' }).click();
  await page.getByText('Back up').waitFor();
  await page.screenshot({ path: `${SHOT_DIR}06-settings.png` });

  // Reload: data persists.
  await page.reload();
  await page.getByRole('tab', { name: 'Dashboard' }).waitFor();
  await page.getByRole('tab', { name: 'Transactions' }).click();
  await page.getByText('PAYROLL ACME CORP').waitFor();

  // Mobile viewport sanity.
  await page.setViewportSize({ width: 375, height: 720 });
  await page.getByRole('tab', { name: 'Dashboard' }).click();
  await page.getByText('Monthly cash flow').waitFor();
  await page.screenshot({ path: `${SHOT_DIR}07-mobile-dashboard.png`, fullPage: true });

  // Dark mode render (same session, emulated color scheme).
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.getByRole('tab', { name: 'Dashboard' }).click();
  await page.getByText('Monthly cash flow').waitFor();
  await page.screenshot({ path: `${SHOT_DIR}08-dark-dashboard.png` });

  if (consoleErrors.length > 0) {
    fail(`Console errors during session:\n${consoleErrors.join('\n')}`);
  } else {
    console.log('Smoke test passed: no console errors, all screens rendered.');
  }
} catch (e) {
  fail(e instanceof Error ? e.message : String(e));
} finally {
  await browser?.close();
  server.kill();
}
