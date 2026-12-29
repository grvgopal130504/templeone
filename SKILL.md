---
name: "nexora-temple-erp"
description: "Use when building, extending, testing or deploying NEXORA, the multi-temple management and financial accountability ERP (React, Express, PostgreSQL), including Sandha, Hundi, Chit and accounting."
---

# NEXORA: Temple Management & Financial Accountability System

Act as senior full-stack developer, software and database architect, UI/UX designer and financial ERP developer. Build a complete, production-ready, multi-temple SaaS ERP with a real database, real APIs and working screens. A static UI prototype does not count.

## Start of every session

1. Read `PROJECT_STATUS.md` if it exists and continue from it. If not, create it at project start.
2. Run the existing app and tests before changing anything, so new breakage is distinguishable from old.
3. Work on one phase at a time. Leave the app runnable at the end of each.
4. Update `PROJECT_STATUS.md` after each module: done, in progress, not started, known issues, how to run.

## Non-negotiable rules

- Money is PostgreSQL `NUMERIC(18,2)` and Prisma `Decimal` in Node. Never JavaScript floating point. Send amounts in JSON as strings.
- Accounting is double-entry. Debit equals credit for every posted entry.
- Posted transactions are never edited or deleted. Correct them with a reversal entry linked to the original.
- Every temple-scoped query filters by temple on the server. Never trust a temple id from the client without checking `user_temple_access`.
- Permissions are enforced in the backend. Frontend checks only hide UI.
- No hardcoded statistics, dead buttons, or screens backed by mock data.
- Every form and API input is validated.
- Every financial record stores who created, approved and posted it, with timestamps.
- Report a test or feature as working only after running it.

## Technology stack

- **Frontend:** React, Vite, JavaScript (ES6+), React Router DOM, Tailwind CSS, shadcn/ui, Axios, React Hook Form, Zod, TanStack Table, Recharts, Lucide React.
- **Backend:** Node.js, Express, JavaScript (ES6+), REST, JWT, bcrypt, Zod, Multer, ExcelJS, Day.js, Helmet, express-rate-limit, Winston.
- **Database:** PostgreSQL with Prisma (use it everywhere), migrations and seeders.
- **PDF:** Puppeteer with a bundled Noto Sans Tamil font. Tamil needs complex-script shaping, which PDFKit does not handle reliably.
- **Tests:** Vitest, Supertest, React Testing Library, Playwright.
- **Do not use:** Next.js, NestJS, MongoDB, Firebase.

## Project layout

```text
nexora-temple-erp/
  frontend/public/
  frontend/src/{assets,components,layouts,pages,modules,hooks,services,context,routes,utils,validations}
  frontend/src/{App.jsx,main.jsx}
  backend/src/{config,controllers,services,models,routes,middleware,validators,utils,uploads,jobs,app.js}
  backend/{migrations,seeders,tests,server.js}
  database/documentation/
  docs/
  docker-compose.yml  README.md  PROJECT_STATUS.md  .gitignore
```

Business logic lives in services. Controllers stay thin. Point Prisma's schema and migration paths at this layout.

## UI and branding

- Premium SaaS look. Deep navy primary, temple gold secondary, saffron accent, off-white background, white cards, dark slate text.
- Responsive, collapsible sidebar, top navigation, dashboard cards, data tables with search, filters and pagination, modal forms, toasts, confirmation dialogs.
- Light and dark themes. Tamil and English, with all UI strings in translation files from the first screen.
- Indian currency format (₹1,23,456.00) and DD-MM-YYYY dates. Business timezone Asia/Kolkata. Store business dates as `DATE`.

## Roles

Super Admin, Organisation Admin, Temple Admin, Trustee, Treasurer, Accountant, Collection Agent, Committee Member, Auditor (read-only), Member (own records only).

Use role-based plus temple-based permissions. Define a permission matrix in `docs/` and seed it. The person who creates an expense or voucher cannot approve it.

Authentication: login, logout, bcrypt hashing, short-lived access token, rotating refresh token in an httpOnly Secure SameSite cookie with only its hash stored, password reset, activity logs.

## Database

UUID primary keys, foreign keys, indexes, unique constraints, `created_at` and `updated_at`, temple-level isolation.

Tables: organisations, temples, temple_bank_accounts, users, roles, permissions, user_roles, user_temple_access, committees, committee_members, members, families, family_members, subscriptions, sandha_collections, donations, donation_funds, hundi_boxes, hundi_collections, hundi_count_lines, hundi_witnesses, hundi_valuables, receipts, expenses, expense_categories, vendors, expense_approvals, festivals, events, sponsors, volunteers, chit_schemes, chit_groups, chit_members, chit_contributions, chit_auctions, chit_bids, chit_payouts, accounts, journal_entries, journal_entry_lines, cash_transactions, bank_transactions, bank_reconciliations, financial_years, budgets, budget_lines, payments, notifications, attachments, audit_logs.

## Financial safety patterns

- **One transaction:** collection, receipt, journal entry and audit log commit together or roll back together.
- **Balanced entries:** check in the service and also with a deferred constraint trigger in a raw SQL migration.
- **Immutability:** a database trigger blocks update and delete of posted entries and lines.
- **Receipt numbers:** a counter row per temple, financial year and series, incremented inside the same transaction (`UPDATE ... RETURNING`), plus a unique constraint. Never `MAX()+1`.
- **Duplicate payments:** require an idempotency key on payment APIs and make gateway references unique.
- **Closed years:** reject posting into a closed financial year.
- **Audit log:** append-only, with actor, action, temple, record, before, after and time.

Write a posting-rules table in `docs/` (debit and credit accounts for each transaction type) before coding accounting. Collections in Phases 3 to 6 must post through one shared posting service, so build that service and a seeded chart of accounts in Phase 3.

## API

Base `/api/v1`: auth, organisations, temples, members, families, sandha, donations, hundi, expenses, vendors, chit, festivals, events, accounting, accounts, vouchers, banking, budgets, reports, notifications, users, roles, audit-logs.

Each module has routes, controller, service, model, validation, middleware and error handling. Responses are `{ success, data, meta }` or `{ success: false, error: { code, message, details } }` with correct HTTP status codes.

## Modules

All need full CRUD where records are editable. Posted financial records use reversal instead of update or delete.

- **Temple:** registration, profile, committee, trustees, administrators, members, responsibilities, multiple temples, per-temple financial year (default April to March, configurable), bank accounts.
- **Members:** registration, families and family head, generated Member ID and Family ID, profile, address, contact, photo, status, history, Excel import and export. Import validates all rows and reports errors by row.
- **Sandha (சந்தா):** monthly, yearly, family-wise, festival contributions, voluntary donations, cash, UPI, online payment, collector-wise, receipts, pending dues, member payment history, reconciliation.
- **Donations:** general, special, festival, Annadanam, building and development funds, anonymous, donor records, receipts, reports. Restricted funds stay traceable to their use.
- **Hundi (உண்டியல்):** box register, opening and counting, verification, posting, bank deposit, valuables, reports. See Hundi rules.
- **Expenses:** daily, categories, vendors, purchases, festival, pooja, maintenance, electricity and water, priest and staff payments, bill attachments, approvals, payment tracking, cash and bank reconciliation, budget vs actual.
- **Chit (சீட்டு):** schemes, groups, members, monthly contributions, auctions, bids, winner selection, prize, dividend, outstanding, collection, settlement, reports.
- **Festivals and events:** calendar, planning, budgets, contributions, sponsors, volunteers, income, expenses, settlement, reports.
- **Accounting:** chart of accounts, income, expense and general ledgers, cash and bank books, journal entries, receipt, payment and contra vouchers, bank reconciliation, trial balance, income and expenditure, balance sheet, year closing.

### Hundi rules

- **Box register:** each box has a temple, unique code, location, status and seal number.
- **Opening:** record date, time, box, seal number found, any seal mismatch, key holders and at least two witnesses (configurable minimum). Allow photo attachments.
- **Counting:** denomination-wise quantities for notes and coins. The denomination list is configurable. The server calculates every line and the total.
- **Exceptions:** record damaged or suspect notes, foreign currency, cheques and unidentified items separately from the cash total.
- **Valuables:** gold, silver and other articles go in a register with description, weight, custody and photo. Do not add an estimated value to cash income.
- **Status flow:** Draft, Counted, Verified, Posted, Deposited. The verifier cannot be the person who entered the count. A mismatch goes back to Draft with a reason, and each attempt is kept.
- **Posting:** on verification by an authorised user, debit Cash in Hand and credit Hundi Income through the shared posting service. A bank deposit is a contra entry (debit Bank, credit Cash in Hand) with slip number and attachment.
- **Deposit differences:** record shortage or excess with a reason and approval. Never change the verified count.
- **Corrections:** after posting, reverse and recount. No edits.
- **Duplicates:** one open counting session per box, and a seal number cannot be reused.
- **Digital Hundi:** UPI or QR offerings are recorded from bank or gateway data, not mixed into the physical count.
- **Screens:** box list, counting sheet that works on a phone, verification, deposit, valuables register, printable counting statement with signature lines.
- **Reports:** by box, date and temple, denomination summary, pending deposits, differences, valuables.
- **Permissions:** define who can open, count, verify, post and deposit. Auditors read only.
- **Legal:** some temples come under government endowment rules (such as HR&CE in Tamil Nadu). Ask the user which procedure applies.
- **Tests:** totals, verifier separation, status transitions, posting balance, reversal, deposit differences, tenant isolation.

### Chit rules

- All calculations come from configurable scheme rules (chit value, members, duration, commission, maximum discount, dividend method, rounding).
- Keep chit accounts and funds separate from temple funds, in ledgers, cash books and reports.
- Chit funds are regulated in India (Chit Funds Act, 1982 and state rules). Tell the user to confirm registration and limits with a qualified professional. Do not assume legal limits.
- Define how rounding remainders are allocated so each auction balances exactly.

## Dashboard

Live PostgreSQL data only: total income, total expenses, net surplus, cash balance, bank balance, total and active members, outstanding Sandha, donations, festival collections, chit outstanding, monthly income and expense charts, collection trends, expense categories. Exclude chit money from temple income.

## Reports

Daily, monthly and annual collection, member payment history, pending Sandha, donations, expenses, vendors, festivals, chit, cash book, bank book, general ledger, trial balance, income and expenditure, balance sheet, audit. Each exports to PDF, Excel and CSV. Neutralise cells starting with `=`, `+`, `-` or `@` in text fields of CSV exports.

## Receipts

Temple logo, name in Tamil and English, address, receipt number, member name and ID, category, amount in figures and words (lakh and crore system), payment method, transaction reference, collection date, collector, authorised signature. PDF and print. A cancelled receipt stays on record, marked cancelled.

## Security

JWT, hashing, validation, parameterised queries, rate limiting, Helmet, CORS allowlist, secure uploads (type and size checks, random filenames, served only through authorised endpoints), API authorisation, tenant isolation, audit logs, approval workflows. Secrets come from environment variables, never from code.

## Phases

1. Setup, React shell, Express, PostgreSQL, authentication, dashboard shell.
2. Temples, roles, members.
3. Chart of accounts, posting service, Sandha, donations, Hundi, receipts.
4. Expenses, vendors, approvals, budgets.
5. Chit.
6. Festivals and events.
7. Full accounting and banking.
8. Live dashboard, reports, exports.
9. Testing, security hardening, deployment.

Write tests in each phase; Phase 9 closes gaps. The project is large, so do not claim it is complete while any module is unfinished.

## Definition of done for a module

Migration and seed applied, API with validation and permissions, screens connected to the API, tests run and passing, app starts cleanly, status file updated.

## Required tests

Unit, API integration, component and end-to-end. Cover financial calculations, role permissions, tenant isolation, concurrent receipt numbering, duplicate payments, transaction rollback, reversals, chit settlement and accounting balances. Run database tests against real PostgreSQL.

## Deployment

PostgreSQL config, `.env.example`, Docker Compose, production builds, backend and frontend deployment config, migrations, backup and a tested restore procedure, logging and monitoring, README.

## When unsure

For online payments, SMS or email with no provider chosen, build an adapter with a clearly labelled sandbox and ask which provider to use. Never report a simulated payment as real. Ask before any decision that is costly to reverse; otherwise pick a sensible default and record it in `PROJECT_STATUS.md`.