# ScaffoldOS

**The AI Operating System for Modern Scaffolding Companies**

A production-oriented, multi-tenant platform that runs the full scaffolding
business workflow — from first enquiry through estimating, quoting, planning,
erection, safety compliance, inspections, invoicing, payment and dismantling.
First tenant: **All Heights Wales Ltd**.

> **Build status:**
> - **Phase 1 (foundation)** — authentication, multi-tenant isolation, RBAC,
>   audit logging. See [`docs/PHASE_1.md`](docs/PHASE_1.md).
> - **Phase 2 (commercial workflow)** — CRM, tenant-configurable scaffold
>   estimator, quotations with version history, and digital acceptance that
>   auto-creates a job. See [`docs/PHASE_2.md`](docs/PHASE_2.md).
> - **Phase 3 (operations core)** — job management, resource planning with
>   conflict warnings, workforce & qualifications, GPS attendance with payroll
>   export, supervisor portal, and the live job dashboard. See
>   [`docs/PHASE_3.md`](docs/PHASE_3.md).
> - **Phase 4 (safety, compliance & digital twin)** — RAMS with versioning &
>   signatures, toolbox talks, digital handovers, the scaffold digital twin with
>   QR scafftags, inspections with auto-scheduling, defect management, and a live
>   compliance dashboard. See [`docs/PHASE_4.md`](docs/PHASE_4.md).
> - **Phase 5 (operations intelligence)** — full material management with a
>   movement ledger, load sheets, digital yard, fleet & plant management,
>   procurement, material forecasting, live job profitability, a company-wide
>   live operations dashboard, and reserve/release automations. See
>   [`docs/PHASE_5.md`](docs/PHASE_5.md).
>
> Later phases (invoicing & payments, customer portal, AI) follow. See the full
> plan in [`docs/ARCHITECTURE_AUDIT.md`](docs/ARCHITECTURE_AUDIT.md).

## Stack

- **Next.js 15** (App Router) + **TypeScript** (strict)
- **PostgreSQL** + **Prisma** (type-safe queries + migrations)
- **Zod** for shared schema validation
- **Tailwind CSS** for UI
- Custom, Auth.js-compatible **session auth** (bcrypt + signed JWT + server-side
  sessions, 2FA-ready)
- **Vitest** (unit/integration) + **Playwright** (E2E smoke)

## Architecture (Phase 1)

```
src/
├── app/                     # Next.js routes (login, dashboard)
├── server/
│   ├── auth/                # password, session, login, actor, current-user
│   ├── db/client.ts         # Prisma client + tenant-isolation extension
│   ├── rbac/                # 17 roles, permissions, authorize()
│   └── audit/               # append-only audit log
└── lib/validation.ts        # shared Zod schemas
prisma/
├── schema.prisma            # Tenant, User, Membership, Session, AuditEvent
├── migrations/
└── seed.ts                  # All Heights Wales + one user per key role
tests/                       # vitest integration + playwright e2e
```

The core safety guarantee — **one company can never see another's data** — is
enforced at the data-access layer: `forTenant(tenantId)` returns a Prisma
client that automatically scopes every query to that tenant.

## Getting started

Requires Node 20+ and a PostgreSQL 14+ instance.

```bash
# 1. Install
npm install

# 2. Configure environment
cp .env.example .env        # then edit DATABASE_URL and AUTH_SECRET

# 3. Create the schema + demo data
npm run db:migrate          # applies migrations
npm run db:seed             # seeds All Heights Wales + demo users

# 4. Run
npm run dev                 # http://localhost:3000
```

### Demo credentials (development only)

All seeded users share the password `Password123!`.

| Email | Role |
|---|---|
| `owner@allheightswales.co.uk` | Company Owner |
| `supervisor@allheightswales.co.uk` | Supervisor (no finance access) |
| `scaffolder@allheightswales.co.uk` | Scaffolder (assigned jobs only) |
| `customer@example.com` | Customer (portal only) |
| `admin@scaffoldos.app` | Platform Super Admin |

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest unit/integration tests |
| `npm run test:e2e` | Playwright E2E smoke test |
| `npm run db:migrate` | Apply Prisma migrations (dev) |
| `npm run db:seed` | Seed demo data |
| `npm run db:reset` | Reset DB and re-seed |

## Testing

```bash
npm test          # 61 tests: isolation, RBAC, auth, pricing, commercial, ops, safety, inventory
npm run test:e2e  # smoke + lead→job + operations + safety + logistics workflows in-browser
```

> Playwright uses the environment's pre-installed Chromium. If the bundled
> browser version differs, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to its path.

Integration tests run against a real PostgreSQL database (they create and
tear down their own isolated fixtures).
