# NEXORA project status
Last updated: 29-12-2026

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
| 9 | Testing, security hardening, deployment | Not started |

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

## Verified on 29-12-2026 (Windows 11, Node 24, PostgreSQL 18, Chrome)
- 73 API tests, 7 component tests, 5 browser tests passed; production build succeeded
- All five migrations applied with `npm run db:migrate`; `prisma migrate diff` reports no
  differences (check constraints, partial indexes and triggers are added by hand)
- Receipt, counting statement and payment voucher PDFs inspected: Tamil shapes correctly

## Not yet verified
- `npm run db:up` (Docker Desktop was paused) and PostgreSQL 16, which Docker Compose uses
- Printing from the browser's print dialog, and on a real printer
- Import of a file saved by real Excel

## Known issues
- **No opening balances yet** (Phase 7), so Cash in Hand and bank balances can go negative when
  expenses are paid from money held before the system was used
- One approval level: there is no second approver for large amounts
- A budget warns when exceeded but does not block approval
- Cash and bank reconciliation is Phase 7; festival-linked expenses come with Phase 6
- **No online payment gateway.** UPI, bank and online payments are recorded by hand with their
  reference. Nothing confirms them against the bank.
- Collector summary shows what each person took in; there is no cash handover sign-off yet
- No screen to close a financial year or enter manual vouchers (Phase 7). Posting into a year
  marked closed in the database is already refused.
- Reports are on screen only; PDF, Excel and CSV exports come in Phase 8
- The dashboard shows no financial figures yet (Phase 8)
- PDFs need Chrome or Edge on the server (`CHROME_PATH`); a deployment image must include one
- Sandha plan amount and start date cannot be edited: end the plan and add another
- `npm audit --omit=dev` reports 6 high and 1 moderate, inside ExcelJS (`unzipper`, `uuid`) and
  the Prisma command-line tool. The offered fixes are breaking version changes.
- Temporary passwords are not forced to change at first sign-in; no screen to edit a user
- No audit log screen; members cannot sign in to see their own records
- Server validation and import error messages are in English only
- Phone-width tables scroll sideways; the built frontend is one file over 500 kB
- Tests print a `pg` deprecation warning from queries Prisma runs inside transactions
- If `npm install` fails with "Cannot read properties of null (reading 'edgesOut')", run
  `npm install --legacy-peer-deps`
- The Vite dev server can miss styles used only by newly added files: restart it

## Decisions (change if needed)
- Project root is the `Nexora_Temple` folder itself
- Prisma 7 with the PostgreSQL driver adapter; Zod for validation
- Schema in `backend/src/models/`, migrations in `backend/migrations/`
- Sign-in by email
- Temple records live under `/api/v1/temples/:templeId/...`, so every query has a checked temple
- Member ID `CODE-M-000001`, family ID `CODE-F-00001`; temple codes are unique and fixed
- Records are deactivated or given a status, not deleted (families and committee seats can be removed)
- TanStack Table is held at version 8
- Expenses are booked when approved (dated on the bill date), not when paid
- Puppeteer-core drives an installed browser, so no browser is downloaded
- Hundi: at least 2 witnesses and Indian notes and coins by default, both set per temple
- A Hundi box with only valuables is posted without an accounting entry
- Reversing a Hundi posting or approving a difference needs `hundi:approve`

## Open questions
- Should large expenses need two approvers, and above what amount?
- **Does HR&CE or another endowment procedure apply to Hundi opening?** The current steps are a
  general design and need confirming before real use.
- Payment gateway and SMS providers (needed for online collection)
- Email provider for password reset (needed before production)
- Which members need their own sign-in?

## How to run
See `README.md`.
