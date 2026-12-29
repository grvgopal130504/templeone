# NEXORA: Temple Management & Financial Accountability System

Phases 1 to 9 are built. Some items in the specification are not: see "Not built" in `PROJECT_STATUS.md`.

## Requirements
- Node.js 22.12 or later
- Docker Desktop (for PostgreSQL), or your own PostgreSQL 16
- Google Chrome or Microsoft Edge (for PDF receipts; set `CHROME_PATH` if installed elsewhere)

## First run
Run these in the project folder, one at a time.

```bash
npm install
npm run setup:env    # writes .env files with random secrets and prints the admin password
npm run db:up        # starts PostgreSQL in Docker
npm run db:setup     # applies migrations and seeds roles + Super Admin
npm run dev          # API on :4000, app on http://localhost:5173
```

If port 5432 or 5173 is already taken (PowerShell):

```powershell
$env:POSTGRES_PORT = '5434'   # before "npm run setup:env"
$env:WEB_PORT = '5174'        # before "npm run dev" or "npm run test:e2e"
```

For another web port, also add its address to `CORS_ORIGINS` and set `APP_URL` in `backend/.env`.
After pulling new code, run `npm install` and `npm run db:setup` again.

After the first sign-in: add an organisation, then a temple, then members and temple access.
For expenses: two people are needed: one enters and pays, the other approves.
Accounting: enter opening balances once under Accounts, Vouchers ("Opening balances").
For money: add a bank account (needed for UPI and deposits) and a Hundi box. Posting rules are
in `docs/posting-rules.md`.

Without Docker: create databases `nexora` and `nexora_test`, then set `DATABASE_URL` and
`TEST_DATABASE_URL` in `backend/.env` to match your server.

## Tests
```bash
npm test                          # API tests (real PostgreSQL, wipes nexora_test) and component tests
npx playwright install chromium   # once
npm run test:e2e                  # browser tests against the development database
```
The browser tests sign in many times: set `AUTH_RATE_LIMIT=1000` in `backend/.env` for them.

## Password reset
No email provider is configured. In development the reset link is printed in the API log.
Nothing is emailed. In production no link is issued anywhere until a provider is added.

## Deployment and backup
See `docs/deployment.md`. Chit rules are in `docs/chit-rules.md`.
