# NEXORA project status
Last updated: 30-12-2026

## Phases
| Phase | Scope | State |
|---|---|---|
| 1 | Setup, React shell, Express, PostgreSQL, authentication, dashboard shell | Done (see "Not yet verified") |
| 2 | Temples, roles and permission matrix, members and families | Done (see "Known issues") |
| 3 | Chart of accounts, posting service, Sandha, donations, Hundi, receipts | Done (see "Known issues") |
| 4 | Expenses, vendors, approvals, budgets | Done (see "Known issues") |
| 5 | Chit | Done |
| 6 | Festivals and events | Done |
| 7 | Full accounting and banking | Done |
| 8 | Live dashboard, reports, exports | Done |
| 9 | Testing, security hardening, deployment | Built; Docker images not yet built or run |

## Module audit, 30-12-2026
- Sidebar lists every module, grouped as in the specification
- Fixed: Collect from Sandha dues, new bank account missing from vouchers and books, budget actuals after
  year close, chit re-settlement, settled festival totals, Sandha plan resume, member history and dropdown,
  donation and vendor report columns, festival link lost on expense edit
- Added: donor register, account rename, plan and festival edit, priest and employee payee types,
  income ledger, expense ledger, budget, festival statement and donor reports, `npm run mockdata`
- Verified: 96 API tests, 7 component tests, 9 browser tests

## Done in Phase 1
- Login, logout, bcrypt, 15-minute access token (memory only), rotating refresh token in an
  httpOnly Secure SameSite=Strict cookie (hash stored), reuse detection, password reset
- Account lock after 5 failed sign-ins, rate limiting, Helmet, CORS allowlist, origin check
- Append-only audit log (database trigger); own recent activity on the dashboard
- 10 roles seeded, `requireRole` middleware (Phase 2 routes use temple permissions instead)
- Tamil and English, light and dark, responsive shell, INR and DD-MM-YYYY helpers

## Done in Phase 2
- Organisations, temples (financial year start month), masked bank accounts
- Permission matrix (`docs/permissions.md`), temple-level access, user accounts, change password
- Committees and trustee board with positions, responsibilities and dates
- Members: generated IDs, profile, photo, status, history, search, filters, pagination,
  Excel template, import (all rows or none, errors by row) and export
- Families with a head and relationships; a member belongs to at most one family
- Temple ownership is checked in the API and, for family and committee links, by database keys

## Done in Phase 3
- Seeded chart of accounts, financial years, one posting service (`docs/posting-rules.md`)
- Database rules: balanced entries, no edits or deletes of posted entries, no posting into a
  closed year, receipts changeable only by cancelling
- Receipts numbered per temple, year and series; idempotency key and unique payment reference
- Sandha plans (member or family), pending dues, collection, payment history, collector summary
- Donations and funds (restricted funds traceable, anonymous donors store no details)
- Hundi: boxes and seals, witnesses, denomination count, exceptions, valuables, reject and
  recount, verify, post, deposit with slip, difference approval, reversal, digital Hundi, reports
- PDF receipt and counting statement with Tamil; temple logo; account balances and journal

## Done in Phase 4
- Expense categories (eight seeded, each with its own ledger account) and vendors with amounts owed
- Expenses: draft, submit, approve or reject, part payments, cancel; bill attachments; history
- The approver cannot pay the same expense (decided 29-12-2026)
- A second person must approve. Approval posts the amount as owed; payment settles it
- Payment vouchers (PDF), idempotent payments, no overpayment, reversal instead of edit
- Budgets per financial year with approval, and budget against actual read from the ledger
- Fixed: stored files (slips, photos, logo) failed to download when the upload folder was under a
  dot-named directory

## Done in Phase 5
- Chit schemes, groups and tickets; auctions, bids, lot and tie handling; dividends by three methods
- Instalments with receipts, prize payment, settlement, reversals; rules in `docs/chit-rules.md`
- Chit money kept in its own accounts, journal and bank accounts, enforced by the database

## Done in Phase 6
- Festivals with budget, sponsors, volunteers, events and a month calendar
- Receipts and expenses can be tagged to a festival; income against spending; settle and reopen

## Done in Phase 7
- Added accounts; receipt, payment, contra, journal and opening vouchers with a second-person approval and reversal
- General ledger, cash book, bank book, bank reconciliation, cash counts, trial balance, income and expenditure, balance sheet, year closing

## Done in Phase 8
- Dashboard of live figures and charts; 17 reports with PDF, Excel and CSV (formulas neutralised)

## Done in Phase 9
- Temporary passwords must be replaced at first sign-in; administrators can reset a password
- One log line per request, a general rate limit, temple-isolation tests for the later modules
- Vulnerable packages replaced through `overrides`; `npm audit` reports none
- Dockerfiles, production Compose file, backup and restore scripts, `docs/deployment.md`

## Verified on 29-12-2026 (Windows 11, Node 24, PostgreSQL 18, Chrome)
- 92 API tests, 7 component tests, 9 browser tests passed; production build succeeded
- `npm audit --omit=dev`: 0 vulnerabilities
- Backup restored into an empty database: counts matched, entries balanced, triggers present
- Receipt, counting statement, payment voucher and donation report PDFs: Tamil shapes correctly

## Not yet verified
- Building and running the Docker images and `npm run db:up` (Docker was not running)
- PostgreSQL 16, which the development Compose file uses
- Printing on a real printer; import of a file saved by real Excel
- Excel and PDF exports of every report (one was opened; the others share the same code)
- Chit receipt PDF has not been looked at
- The new screens were not checked by eye in Tamil, dark theme or phone width

## Not built
- **Member sign-in to own records**, and a notifications module (the specification lists both)
- **Online payments, SMS and email**: no provider chosen; the reset email is a labelled sandbox
- Audit log has a report (with export) but no dedicated search screen
- One approval level only; no second approver for large amounts
- Cash handover sign-off for collectors
- Chit commission reaches temple funds only by hand; no chit notices or member signatures
- Alerts and central log storage

## Known issues
- A budget warns when exceeded but does not block approval
- UPI, bank and online payments are recorded by hand; only bank reconciliation confirms them
- Server validation and import error messages are in English only
- Phone-width tables scroll sideways; the main script is over 500 kB
- Sandha plan amount and start date cannot be edited: end the plan and add another
- Tests print a `pg` deprecation warning from queries Prisma runs inside transactions
- The Vite dev server can miss styles used only by newly added files: restart it
- Restart the API after `prisma generate`

## Decisions (change if needed)
- Project root is the `Nexora_Temple` folder; Prisma 7 with the PostgreSQL driver adapter
- Temple records live under `/api/v1/temples/:templeId/...`, so every query has a checked temple
- Records are deactivated or given a status, not deleted
- Expenses are booked when approved, not when paid
- Hundi: at least 2 witnesses and Indian notes and coins by default, set per temple
- Chit: duration equals the number of tickets; commission stays in the chit books; no legal limits assumed
- Year closing moves the surplus to the General Fund and cannot be undone
- A bank reconciliation is saved only when the statement matches exactly

## Open questions
- Does HR&CE or another endowment procedure apply to Hundi opening? Confirm before real use
- Are the chit groups registered as required? Confirm limits with a qualified professional
- Which payment gateway, SMS and email providers?
- Should large expenses need two approvers, and above what amount?
- Which members need their own sign-in?

## How to run
See `README.md`; deployment in `docs/deployment.md`.

## Design refresh, 30-12-2026

The template design, animations and fonts (Inter, Noto Sans Tamil) of TradeOne_SAAS are applied to the frontend. The temple colours (navy, gold, saffron) stay the default; TradeOne's twelve colour themes are selectable from the palette button. Checked: component tests (with the temporary setup workaround), production build, 9/9 browser tests. New Tamil strings have not been reviewed by a reader.

## Responsive layout, 30-12-2026

Below 1024px the sidebar is a slide-out menu; on phones it also holds language, theme and sign out, dialogs open as bottom sheets, and any table too wide for its space shows one card per row (`useResponsiveTables`). Checked at 320, 375, 768, 1024 and 1280px wide in Chrome with sample data, including the 22 reports and Tamil at 320px; 9/9 browser tests, 7/7 component tests and the build pass. Not checked on a physical phone or in Safari.

## Dashboard rebuild, 30-12-2026

- Eight headline cards (income, expenses, surplus, cash, bank, donations, outstanding Sandha, active members). The system user and session cards are gone.
- Charts: area, stacked bar, bar with line, donut, pie, horizontal bar, radar (bars below three categories), radial and grouped bar.
- Drill-down: cards, chart parts and legends open the records behind them (`GET /temples/:id/dashboard/drill`). The budget chart has no "view all".
- Checked: 97 API tests, 7 component tests and 9 browser tests pass. The browser tests needed `--timeout=120000`; some ran past the default 30 s.

## Workspace tabs and start-up (30 Dec 2026)

- Every page opened stays open as a tab (`components/WorkspaceTabs.jsx`): pinned Dashboard, close, close all, scroll, and Tab settings (limit 1–10, default 10). Tabs survive a refresh and are cleared on sign-out.
- At start-up one full-window loading screen stays until the first page is ready, so it neither moves nor restarts; later loads show inside the page.
- The default accent is orange; the login page shows a health tag; the backend root answers with a welcome message.

