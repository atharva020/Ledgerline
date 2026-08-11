/**
 * Realistic bank-export fixtures covering the four format families the spec
 * requires. Used by tests and available to exercise the import pipeline.
 */

/** US-style: comma delimiter, MDY dates, single signed amount column. */
export const FIXTURE_US_COMMA = `Date,Description,Amount
01/05/2024,PAYROLL ACME CORP,2500.00
01/06/2024,TRADER JOES #512,-84.31
01/15/2024,COMCAST CABLE,-89.99
01/20/2024,"AMAZON.COM, INC",-32.50
01/25/2024,SHELL OIL 5711,-45.00
`;

/** EU-style: semicolon delimiter, DMY dotted dates, comma decimals. */
export const FIXTURE_EU_SEMICOLON = `Buchungstag;Verwendungszweck;Betrag
05.01.2024;GEHALT ACME GMBH;2.500,00
08.01.2024;REWE MARKT 0451;-84,31
15.01.2024;TELEKOM DEUTSCHLAND;-49,99
20.01.2024;AMAZON EU S.A.R.L;-32,50
`;

/** Two-column debit/credit convention with unsigned values, YMD dates. */
export const FIXTURE_DEBIT_CREDIT = `Date,Details,Withdrawals,Deposits
2024-01-05,SALARY ACME,,2500.00
2024-01-08,GROCERY OUTLET,84.31,
2024-01-15,CITY WATER UTILITY,61.20,
2024-01-22,TRANSFER FROM SAVINGS,,300.00
`;

/** Tab-separated, no header row, DMY slashed dates. */
export const FIXTURE_TAB_NO_HEADER = `15/01/2024\tCOFFEE CORNER\t-3.50
16/01/2024\tBOOKSHOP LANE\t-18.99
28/01/2024\tRENT JANUARY\t-1200.00
31/01/2024\tINTEREST PAID\t1.23
`;
