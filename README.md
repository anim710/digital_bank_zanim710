# Corvane Bank: Digital Banking Management System

A full-stack, simulated digital bank built with **Next.js 16 (App Router)**, **TypeScript**, **Redux Toolkit + RTK Query**, **PostgreSQL + Prisma**, and **Auth.js**. It covers three roles (Admin, Bank Staff, Customer) and implements real banking workflows: atomic double-entry transfers, approval-based deposits and withdrawals, a loan lifecycle with amortised repayment schedules, rule-based fraud flags, step-up 2FA, PDF receipts and statements.

> Simulated banking for assessment purposes. No real money, cards or banking credentials are used.

- **Live demo:** https://digital-bank-zanim710.vercel.app
- **Repository:** https://github.com/anim710/digital_bank_zanim710

---

## Demo credentials

| Role     | Email                 | Password       | Notes                       |
|----------|-----------------------|----------------|-----------------------------|
| Admin    | `admin@corvane.test`  | `Admin@12345`  | Full management access      |
| Staff    | `staff@corvane.test`  | `Staff@12345`  | Operations / review queues  |
| Customer | `alice@corvane.test`  | `Customer@123` | Transaction PIN: **`1234`** |

Other seeded customers (same password, PIN `1234`): `bob@`, `carol@`, `daniel@` (`@corvane.test`). `emma@` has an unverified identity and no PIN yet. `frank@` is **blocked** (login is refused). The login page has one-click buttons that fill in each role.

**2FA demo:** transfers of **$1,000 or more** need a one-time code. Click *Send verification code* in the confirm dialog. The code is delivered to the in-app notification centre (bell icon), which simulates SMS.

---

## Features

### Customer
- Dashboard: total balance, total deposits and withdrawals, active loans, account cards, balance distribution, **monthly spending**, **monthly deposit history**, **transaction distribution**, recent transactions, account info. An **account switcher** (stored in Redux) rescopes every figure to one account.
- Accounts: number, type (Savings / Current / Business), balance, status and limits. **Statements as PDF or CSV** for any date range.
- **Fund transfers** between own accounts or to other customers, with recipient confirmation (masked name), fee preview, PIN, OTP above the threshold and idempotent submission. Each transfer gets a unique `TXN-YYYYMMDD-XXXXXXXX` ID and a downloadable **PDF receipt**.
- Deposit and withdrawal **requests** (Pending → Approved / Rejected by staff).
- Transaction history: search by transaction ID, date range, type and status filters, pagination, detail view with ledger entries.
- Loans: apply with a live repayment estimate, track status, see the repayment schedule, remaining balance and repayment history, and **pay instalments**.
- Notifications for money received, transfer completed, deposit approved, withdrawal rejected, loan approved or rejected, and security events.

### Bank staff
- Work queues: pending cash requests, pending loans, flagged transactions.
- Register customers (optionally opening a first account), open accounts, **verify customer identity (KYC)**.
- Review and approve or reject deposit and withdrawal requests.
- Search and filter all transactions, and **flag suspicious transactions** for admin review.
- Loan assistance: review applicant info, **add internal notes**, **forward to an admin**. Staff **cannot** approve loans or change bank-wide settings (enforced by the API).

### Admin
- Analytics dashboard with every required KPI and charts: **monthly transaction volume, deposits vs withdrawals, account distribution, loan approval statistics, monthly banking activity**. All figures come from live data.
- Customer management: search, details, transaction history, **activate / deactivate / block**.
- Bank accounts: list, edit details, **freeze / unfreeze / close**, **per-account transaction limits**.
- Loans: approve (with interest rate) or reject (with reason), **disburse** as a recorded transaction, view repayments.
- Flagged-transaction review: clear the flag or **reverse** a transfer (compensating ledger entries).
- **Limits & fees:** daily transfer limit, max single transaction, minimum balance, transfer fee, 2FA threshold, large-transaction alert.

### Bonus challenges implemented
All seven bonus challenges: PDF receipts, notifications, configurable limits, CSV and PDF statement export, 2FA step-up, rule-based suspicious-transaction detection, and complete light/dark mode.

---

## User roles & permissions

| Capability                                       | Customer | Staff | Admin |
|--------------------------------------------------|:--------:|:-----:|:-----:|
| Own dashboard, accounts, transfers, loans        | ✔ (own)  |       |       |
| View all customers / transactions / loans        |          |   ✔   |   ✔   |
| Register customers, open accounts, verify KYC    |          |   ✔   |   ✔   |
| Approve or reject deposit and withdrawal requests|          |   ✔   |   ✔   |
| Flag transactions, add loan notes, forward loans |          |   ✔   |   ✔   |
| Approve, reject or disburse loans                |          |       |   ✔   |
| Activate, deactivate or block customers          |          |       |   ✔   |
| Freeze accounts, set per-account limits          |          |       |   ✔   |
| Bank-wide limits & fees, reverse transfers       |          |       |   ✔   |

Authorization is enforced in **three layers**:
1. `src/proxy.ts` (Next 16's replacement for middleware) redirects users away from other roles' page areas.
2. Role layouts (`src/app/(app)/{admin,staff,customer}/layout.tsx`) re-check on the server.
3. **Every API service function** checks the role and **object ownership** itself. Customers get `404` (not `403`) for resources that aren't theirs, so IDs can't be probed. Hiding UI is never relied on.

Nobody can review their own request or decide their own loan.

---

## Architecture

```
src/
  app/                 Routes (App Router). Pages are thin: they pick a feature view.
    api/v1/...         REST route handlers (transport layer: parse → authorize → service → JSON)
    (app)/...          Authenticated area: customer/, staff/, admin/, notifications, profile
  server/              Server-only code ("server-only" import guard)
    services/          Business logic: transfers, requests, loans, transactions, accounts,
                       customers, analytics, documents (PDF/CSV), security (PIN/OTP), rules
    db.ts env.ts http.ts errors.ts schemas.ts session.ts authz.ts log.ts
  features/<feature>/  Redux slice + RTK Query endpoints + views for that feature
  store/               configureStore, baseApi, typed hooks
  components/          Design-system UI kit, app shell, charts
prisma/                schema, migrations, seed
tests/                 unit + integration tests (real PostgreSQL)
```

**Layering:** route handler (transport) → service (business rules, authorization, transactions) → Prisma (data access). Services receive the DB client as a parameter, so integration tests run them against a real database.

### Redux Toolkit architecture
- `store/index.ts`: `makeStore(user)` creates one store per browser session (App Router pattern). The auth state is preloaded from the server session.
- **Slices** (feature-based):
  - `auth`: session user and status. Async thunks `login` / `logout` wrap Auth.js `signIn` / `signOut`.
  - `accounts`: the selected account for the account switcher.
  - `transactions`: filters (search, type, status, date range, flagged, page).
  - `loans`: loan filters and page.
  - `ui`: sidebar, toasts, and a **centralised loading state**. A counter driven by `isPending` / `isFulfilled` / `isRejected` matchers powers the global progress bar.
- **Centralised error handling:** the `ui` slice turns every rejected mutation into a toast built from the server's RFC 9457 `detail`. A 401 from any request dispatches `sessionExpired`, which clears the RTK Query cache and sends the user to login.

### RTK Query implementation
- One `baseApi` (`store/api.ts`) with `fetchBaseQuery('/api/v1')`. Each feature injects its endpoints (`features/*/xApi.ts`).
- **Tag-based cache invalidation:** a transfer invalidates `Transaction`, `Account`, `Dashboard` and `Notification`, so balances, history, charts and the bell update everywhere automatically. Loans, requests, customers and settings have their own tags.
- `refetchOnFocus` / `refetchOnReconnect`. The notification bell polls every 30s, skipped when the tab is unfocused and excluded from the global progress bar.
- Money-moving mutations send an **`Idempotency-Key`** header generated per attempt.

### Authentication strategy
- **Auth.js v5 (NextAuth) Credentials provider**, JWT session in an httpOnly cookie, 8-hour lifetime. The token carries `id` and `role`.
- Passwords and PINs are hashed with **bcrypt** (cost 12).
- **Brute-force protection in the database** (works across serverless instances): login locks for 15 minutes after 5 failures, and the PIN locks for 15 minutes after 5 failures. Unknown emails still pay a bcrypt compare, which prevents timing-based user enumeration.
- **Blocked or deactivated users are rejected on the next request**, even with a valid JWT: `getActor()` reloads the user from the DB on every API call.
- Post-login redirects only accept same-site paths inside the user's own area, which prevents open redirects.

---

## Transaction processing logic

All money movement lives in `src/server/services/` and runs inside a **single PostgreSQL transaction**:

1. **Validate input** at the boundary with strict Zod schemas, which reject unknown fields. Amounts arrive as decimal **strings** and are converted to **BigInt cents**. Floats never touch money. Client-sent balances are impossible: a `balance` field is rejected.
2. **Check the PIN** (with lockout), plus an **OTP** at or above the 2FA threshold. OTP codes are HMAC-hashed, expire after 5 minutes, allow at most 5 attempts and are **single-use** via a conditional update.
3. **Lock rows**: `SELECT … FOR UPDATE` on the sender and receiver, in a **deterministic id order** so concurrent transfers serialise instead of deadlocking.
4. **Check rules against the locked rows:** ownership, both accounts active, owner active, **KYC verified** before money can leave, single limit, **daily limit** (sum of today's transfers, read under the lock), sufficient funds and minimum balance. Each rule fails with a stable error code (`INSUFFICIENT_FUNDS`, `LIMIT_DAILY`, …).
5. **Fraud rules** (`rules.ts › assessRisk`): large amount, velocity (≥5 debits in 10 minutes), half or more of the balance sent to a first-time recipient, and a large transfer from a new account. Flags notify admins.
6. **Post:** create one `Transaction`, then one immutable `LedgerEntry` per balance change (debit sender `amount + fee`, credit receiver `amount`) with `balanceAfter`, then the notifications. **Commit or roll back together**: a failed transfer can never debit only one side.
7. **Idempotency:** `UNIQUE(initiatedById, idempotencyKey)`. A retry, or a concurrent duplicate, returns the original transaction (`200` + `Idempotent-Replayed: true`) instead of moving money twice.

Deposits and withdrawals create a `PENDING` transaction and request. Staff approval locks the account, re-checks funds and posts the ledger entry. Rejection marks the transaction `FAILED`. Loan disbursement is a `LOAN_DISBURSEMENT` transaction. Repayments are `LOAN_REPAYMENT` transactions that pay the next instalment. Reversal appends compensating entries and marks the original transfer `REVERSED`, so history is never deleted.

**Last line of defence:** database `CHECK` constraints (`balance >= 0`, `amount > 0`, distinct transfer parties, a settings singleton, …).

---

## Database structure

PostgreSQL via Prisma (`prisma/schema.prisma`, migrations in `prisma/migrations`). Money is stored as `BIGINT` cents and timestamps as `timestamptz` (UTC).

| Table | Purpose |
|---|---|
| `User` | All roles. Role, status (active / inactive / blocked), KYC status, bcrypt password and PIN hashes, lockout counters |
| `Account` | Number (unique, 10 digits), type, status, balance, per-account limit overrides, owner |
| `Transaction` | Unique reference, type, status, amount, fee, sender and receiver accounts, idempotency key, fraud flag, reversal audit |
| `LedgerEntry` | Immutable double-entry rows: account, debit / credit, amount, balance after |
| `DepositWithdrawalRequest` | Customer requests, 1:1 with their transaction, reviewer and note |
| `Loan`, `LoanInstallment`, `LoanNote` | Applications, the amortised schedule, internal staff notes |
| `BankSettings` | Singleton row of bank-wide limits and fees |
| `Notification`, `OtpChallenge` | In-app notifications, step-up verification codes |

Indexes follow the real query patterns (account + date for history and statements, status queues, flagged, role + date).

---

## Security implementation

- Server-side authorization and ownership checks on every endpoint. Customers can't see other customers' data (404).
- Strict schema validation that rejects unknown keys. Amount parsing is exact. All SQL is parameterised (Prisma / tagged `$queryRaw`).
- Atomic transfers with row locks, DB `CHECK` constraints, idempotency keys and duplicate-review guards (`409`).
- PIN + OTP step-up, login and PIN lockouts, bcrypt hashing. Secrets are never returned: hashes are omitted globally in the Prisma client.
- RFC 9457 problem+json errors with a request id. No stack traces leak. Structured JSON logs with no PII or secrets.
- CSRF: Auth.js CSRF token on login. API mutations require `application/json` with SameSite cookies.
- Security headers (`X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`).
- CSV export neutralises spreadsheet formula injection. PDF text is sanitised.

---

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL connection string |
| `AUTH_SECRET` | yes | ≥ 32 random characters. Signs session JWTs and OTP hashes (`npx auth secret`) |
| `TEST_DATABASE_URL` | no | Database for `npm test` (default: local Docker `bank_test`) |

They are validated with Zod on first use, and the app fails fast with a list of the missing keys. See `.env.example`.

---

## Local setup

Prerequisites: Node.js ≥ 20.9 and Docker (or any PostgreSQL 14+).

```bash
npm install                      # also runs `prisma generate`
cp .env.example .env             # then set AUTH_SECRET
docker compose up -d             # PostgreSQL on localhost:5433 (+ bank_test database)
npx prisma migrate deploy        # create the schema
npm run db:seed                  # demo users + 12 months of history
npm run dev                      # http://localhost:3000
```

To wipe and reseed an existing database: `SEED_RESET=true npm run db:seed`. The seed refuses to touch a non-empty database without this flag.

### Quality checks
```bash
npm run typecheck   # tsc --noEmit (strict)
npm run lint        # eslint
npm test            # unit + integration tests against real PostgreSQL (bank_test)
npm run build       # production build
```
Run `DATABASE_URL=<test db> npx prisma migrate deploy` once before the first test run.

The test suite covers the rules (limits, fraud, amortisation, money parsing) and integration with a real database:
- Atomic transfers and fees.
- **10 concurrent transfers that can never overdraw an account.**
- Idempotent retries.
- PIN lockout, OTP single use, KYC, frozen accounts and limits.
- Ownership isolation.
- Request approval, including no self-approval.
- The full loan lifecycle, from application to repayment.
- Transfer reversal.

---

## Deployment (Vercel + managed PostgreSQL)

1. Create a PostgreSQL database (e.g. Neon, Supabase or Vercel Postgres) and copy its connection string.
2. Push this repository to GitHub and import it in Vercel (framework preset: Next.js).
3. Set the `DATABASE_URL` and `AUTH_SECRET` environment variables in Vercel.
4. Apply the schema and seed once from your machine:
   ```bash
   DATABASE_URL="<production url>" npx prisma migrate deploy
   DATABASE_URL="<production url>" npm run db:seed
   ```
5. Deploy. `postinstall` runs `prisma generate` during the Vercel build. Health check: `GET /api/v1/health`.

---

## Tech stack & additional libraries

| Area | Choice |
|---|---|
| Framework | Next.js 16 (App Router, `proxy.ts`), React 19, React Compiler |
| Language | TypeScript (strict) |
| Styling | Tailwind CSS v4 with a token-based design system (light/dark via `next-themes`) |
| State | Redux Toolkit 2 (slices, async thunks, matchers) + **RTK Query** |
| Charts | Recharts 3 |
| Auth | Auth.js v5 (NextAuth) Credentials + JWT |
| Database | PostgreSQL 17 + Prisma 7 (`@prisma/adapter-pg`) |

Additional libraries, and why:
- `zod`: schema validation at the API boundary.
- `bcryptjs`: password and PIN hashing.
- `pdf-lib`: server-side PDF receipts and statements, with no browser dependency.
- `lucide-react`: icons.
- `server-only`: a build-time guard that keeps DB code out of client bundles.
- `tsx`: runs the TypeScript seed and tests.
- `dotenv`: loads `.env` for the Prisma CLI.

Tests use Node's built-in `node:test` runner, so no extra test framework is needed.
