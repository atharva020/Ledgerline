/**
 * Generates the static brand assets committed under public/:
 *   icon-512.png, icon-192.png   — PWA manifest icons (transparent corners)
 *   icon-512-maskable.png        — full-bleed variant for maskable contexts
 *   apple-touch-icon.png         — 180px iOS home-screen icon
 *   og.png                       — 1200x630 Open Graph / Twitter card
 *
 * Run with: npm run assets
 */
import { copyFileSync } from 'node:fs';
import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const pub = path.join(here, '..', 'public');
const svgUrl = 'file://' + path.join(pub, 'favicon.svg');
const fontUrl =
  'file://' +
  path.join(
    here,
    '..',
    'node_modules',
    '@fontsource',
    'marcellus',
    'files',
    'marcellus-latin-400-normal.woff2',
  );

const GUILLOCHE =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='28'%3E%3Cg fill='none' stroke='%23ffffff' stroke-opacity='.07'%3E%3Cpath d='M0 14 Q20 3 40 14 T80 14 T120 14 T160 14'/%3E%3Cpath d='M0 14 Q20 25 40 14 T80 14 T120 14 T160 14'/%3E%3Cpath d='M0 5 Q20 16 40 5 T80 5 T120 5 T160 5'/%3E%3Cpath d='M0 23 Q20 12 40 23 T80 23 T120 23 T160 23'/%3E%3C/g%3E%3C/svg%3E\")";

const ogHtml = `<!doctype html>
<html><head><style>
  @font-face {
    font-family: 'Marcellus';
    src: url('${fontUrl}') format('woff2');
  }
  * { margin: 0; box-sizing: border-box; }
  body {
    width: 1200px; height: 630px; overflow: hidden;
    background: ${GUILLOCHE}, #174536;
    font-family: 'Marcellus', Georgia, serif;
    color: #f2ede0;
    display: flex; align-items: center; gap: 70px;
    padding: 0 80px;
  }
  .brand h1 { font-size: 92px; font-weight: 400; letter-spacing: 0.01em; }
  .brand .tag { font-size: 30px; opacity: 0.85; margin-top: 6px; }
  .brand .sub {
    font-family: system-ui, sans-serif; font-size: 22px; opacity: 0.7;
    margin-top: 40px; max-width: 480px; line-height: 1.5;
  }
  .sheet {
    width: 400px; height: 470px; flex-shrink: 0; margin-left: auto;
    background: linear-gradient(to right, transparent 44px, #c4574a 44px, #c4574a 45.5px,
      transparent 45.5px, transparent 51px, #c4574a 51px, #c4574a 52.5px, transparent 52.5px), #fcfdf9;
    border-radius: 3px;
    box-shadow: 0 24px 60px rgba(0,0,0,0.45);
    padding: 44px 36px 0 74px;
    color: #18231d;
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 19px;
    transform: rotate(1.6deg);
  }
  .sheet .row {
    display: flex; justify-content: space-between;
    padding: 15px 0; border-bottom: 1px solid #dde0d2;
  }
  .sheet .cr { color: #17784b; }
  .sheet .dr { color: #ae392d; }
</style></head>
<body>
  <div class="brand">
    <h1>Ledgerline</h1>
    <div class="tag">your statements, your machine</div>
    <div class="sub">Import bank CSVs, categorize with rules you control, see where the money goes. Nothing ever leaves your browser.</div>
  </div>
  <div class="sheet">
    <div class="row"><span>PAYROLL ACME</span><span class="cr">2,500.00</span></div>
    <div class="row"><span>TRADER JOES</span><span class="dr">-84.31</span></div>
    <div class="row"><span>COMCAST CABLE</span><span class="dr">-89.99</span></div>
    <div class="row"><span>SHELL OIL</span><span class="dr">-45.00</span></div>
    <div class="row"><span>CITY WATER</span><span class="dr">-61.20</span></div>
    <div class="row"><span>NET</span><span class="cr">+2,219.50</span></div>
  </div>
</body></html>`;

const maskableHtml = `<!doctype html>
<html><body style="margin:0;width:100vw;height:100vh;background:#174536;display:grid;place-items:center">
<img src="${svgUrl}" style="width:80vw;height:80vw" />
</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage();

for (const { size, file } of [
  { size: 512, file: 'icon-512.png' },
  { size: 192, file: 'icon-192.png' },
  { size: 180, file: 'apple-touch-icon.png' },
]) {
  await page.setViewportSize({ width: size, height: size });
  await page.goto(svgUrl);
  await page.screenshot({ path: path.join(pub, file), omitBackground: true });
  console.log(`wrote public/${file}`);
}

// Leave the SVG document; setContent only works on HTML documents.
await page.goto('about:blank');

await page.setViewportSize({ width: 512, height: 512 });
await page.setContent(maskableHtml);
await page.screenshot({ path: path.join(pub, 'icon-512-maskable.png') });
console.log('wrote public/icon-512-maskable.png');

await page.setViewportSize({ width: 1200, height: 630 });
await page.setContent(ogHtml, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: path.join(pub, 'og.png') });
copyFileSync(path.join(pub, 'og.png'), path.join(pub, 'share.png'));
console.log('wrote public/og.png and public/share.png');

await browser.close();
