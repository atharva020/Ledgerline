/**
 * Amount parsing for bank CSVs. Handles:
 *  - US style: 1,234.56
 *  - EU style: 1.234,56 and 1234,56
 *  - Currency symbols and codes: $12.34, 12.34 USD, €12,34, ₹1,234.00
 *  - Negatives: -12.34, (12.34), 12.34-, trailing "DR"
 * All results are integer cents.
 */

export type DecimalStyle = 'dot' | 'comma';

/** Parse one amount string to integer cents under a known decimal style. */
export function parseAmount(raw: string, style: DecimalStyle): number | null {
  let s = raw.trim();
  if (s === '') return null;

  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1).trim();
  }
  if (/-\s*$/.test(s)) {
    negative = true;
    s = s.replace(/-\s*$/, '').trim();
  }
  if (/\bDR\.?$/i.test(s)) {
    negative = true;
    s = s.replace(/\bDR\.?$/i, '').trim();
  }
  s = s.replace(/\bCR\.?$/i, '').trim();
  if (s.startsWith('-')) {
    negative = !negative;
    s = s.slice(1).trim();
  }
  if (s.startsWith('+')) {
    s = s.slice(1).trim();
  }
  // Strip currency symbols/codes and whitespace group separators.
  s = s.replace(/[A-Za-z]{2,4}$/, '').trim();
  s = s.replace(/^[^0-9.,-]+/, '').trim();
  s = s.replace(/\s/g, '');
  if (s === '' || !/\d/.test(s)) return null;

  let normalized: string;
  if (style === 'dot') {
    if (!/^[\d,]*(\.\d+)?$/.test(s)) return null;
    normalized = s.replace(/,/g, '');
  } else {
    if (!/^[\d.]*(,\d+)?$/.test(s)) return null;
    normalized = s.replace(/\./g, '').replace(',', '.');
  }
  const value = Number(normalized);
  if (!Number.isFinite(value)) return null;
  const cents = Math.round(value * 100);
  return negative ? -cents : cents;
}

/**
 * Infer whether a column of amount strings uses dot-decimals or comma-decimals.
 * Evidence: which separator appears last, group sizes, and parse success rates.
 */
export function inferDecimalStyle(samples: string[]): DecimalStyle {
  let dotVotes = 0;
  let commaVotes = 0;
  for (const raw of samples) {
    const s = raw.trim();
    const lastDot = s.lastIndexOf('.');
    const lastComma = s.lastIndexOf(',');
    if (lastDot === -1 && lastComma === -1) continue;
    if (lastDot > lastComma) {
      // "1.234" with exactly 3 trailing digits could be a comma-style group;
      // "12.34" (1-2 trailing digits) is strong dot-decimal evidence.
      const trailing = s.length - lastDot - 1;
      if (trailing === 3 && lastComma === -1 && /^\d{1,3}\.\d{3}$/.test(s.replace(/^-/, ''))) {
        commaVotes += 0.25;
      } else {
        dotVotes += 1;
      }
    } else {
      const trailing = s.length - lastComma - 1;
      if (trailing === 3 && lastDot === -1) {
        // "1,234" is far more likely a dot-style group separator.
        dotVotes += 0.75;
      } else {
        commaVotes += 1;
      }
    }
  }
  return commaVotes > dotVotes ? 'comma' : 'dot';
}

/** Fraction of non-empty samples parseable as amounts under the inferred style. */
export function amountLikeness(samples: string[]): number {
  const nonEmpty = samples.filter((s) => s.trim() !== '');
  if (nonEmpty.length === 0) return 0;
  const style = inferDecimalStyle(nonEmpty);
  const ok = nonEmpty.filter((s) => parseAmount(s, style) !== null).length;
  return ok / nonEmpty.length;
}
