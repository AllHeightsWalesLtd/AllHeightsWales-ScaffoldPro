# ScaffoldOS — Architecture Audit & Implementation Plan

**The AI Operating System for Modern Scaffolding Companies**

- **Product:** ScaffoldOS
- **First tenant:** All Heights Wales Ltd
- **Target:** Multi-tenant SaaS for scaffolding companies
- **Audit date:** 2026-07-22
- **Status:** Phase 0 — Audit complete, awaiting approval to begin Phase 1

---

## 1. Executive Summary

The repository is **not** an existing application to refactor. It is a 4-file
placeholder skeleton with no framework, no database, no authentication, no
dependencies, and no business logic. In practice this is a **greenfield build**.

That is good news: there is no legacy debt, no broken workflows to unpick, and
no risky migration. It also means the audit's job is less "what is wrong with
the code" and more "what is the correct foundation to lay down so that the
28-module product brief can be built safely, phase by phase."

**Recommendation:** Adopt a single-codebase, type-safe, multi-tenant
architecture (Next.js + PostgreSQL + Prisma) with tenant isolation and
role-based access control baked into the data layer from day one. Do **not**
scaffold all 28 modules at once. Build Phase 1 (foundation) as the smallest
complete, tested vertical slice, then proceed with approval.

---

## 2. Current State Audit

### 2.1 Current technology stack

| Layer | What exists | Assessment |
|---|---|---|
| Frontend | React 18 (`createRoot`), raw JSX, no build tooling | Placeholder only |
| Backend | Single `console.log` in `backend/index.js` | Placeholder only |
| Database | None | Missing |
| Auth | None | Missing |
| Package manager / deps | No `package.json` anywhere | Missing |
| Tests | None | Missing |
| CI / tooling | None | Missing |

### 2.2 Current folder structure

```
AllHeightsWales-ScaffoldPro/
└── AllHeightsWales-ScaffoldPro.zip
    ├── frontend/public/index.html   (empty <div id="root">)
    ├── frontend/src/index.jsx       (React bootstrap)
    ├── frontend/src/App.jsx         (returns a single <div> of text)
    └── backend/index.js             (console.log('Backend placeholder'))
```

Total: **4 files, 421 bytes of source.**

### 2.3 Existing pages and modules

None. `App.jsx` renders the static string "All Heights Wales Ltd. ScaffoldPro".
There is no routing, no navigation, no module structure.

### 2.4 Database structure

None. No schema, no ORM, no migrations, no seed data.

### 2.5 Authentication approach

None. No sessions, no users, no roles, no tenancy.

### 2.6 Working features

None beyond rendering a single line of text.

### 2.7 Broken or incomplete features

Everything in the product brief is unbuilt. There are, however, **no broken
features** because there is no functionality to break.

### 2.8 Security concerns

- No tenant isolation model exists yet — this must be designed **before** any
  data access code is written, because retrofitting isolation is the single
  most common cause of cross-tenant data leaks.
- No auth, no input validation, no audit logging, no secret management.
- Backend and frontend are split into two folders but no boundary or API
  contract is defined.

### 2.9 Data model concerns

There is no data model. The main risk going forward is **modelling tenancy and
RBAC late**. Both must be first-class in the schema (a `tenantId` on every
tenant-owned table, enforced at the data-access layer).

### 2.10 Duplicate or placeholder code

The entire codebase is placeholder. There is nothing to preserve except the
product name and the intent.

---

## 3. Recommended Architecture

The brief demands: strong TypeScript typing, reusable components, clear
service/data-access layers, schema validation, RBAC, tenant isolation, audit
logging, migrations, secure file access, tests, and a path to multi-tenant
SaaS. The following stack satisfies all of these with the fewest moving parts.

### 3.1 Proposed stack

| Concern | Choice | Why |
|---|---|---|
| Framework | **Next.js 15 (App Router) + TypeScript** | One codebase for UI + API routes, SSR, mobile-friendly, easy Vercel/Node deploy. Serves office desktop, worker mobile portal, and customer portal from one app. |
| Database | **PostgreSQL** | Relational integrity for the job → quote → invoice chain; row-level tenancy; JSON columns where needed. |
| ORM / migrations | **Prisma** | Type-safe queries, first-class migrations, generates TS types from schema — enforces "strong typing" end to end. |
| Validation | **Zod** | Runtime schema validation shared between API and forms. |
| Auth | **Auth.js (NextAuth) + credentials/session**, 2FA-ready | Sessions, role claims, extensible to SSO later. |
| Access control | **Custom RBAC + tenant-scoped Prisma middleware** | Every query auto-filtered by `tenantId`; permissions checked per action. |
| UI | **React + Tailwind CSS + shadcn/ui** | Accessible, responsive, premium feel, reusable components. |
| State / data fetching | **TanStack Query** (client) + server components | Loading/empty/error states as a standard. |
| File storage | **Provider-neutral storage interface** (local dev → S3-compatible prod) | Secure, signed URLs; no provider hard-coded. |
| Background jobs / automation | **Event bus + job queue abstraction** (in-process to start) | Powers the automation engine (Section 25 of brief). |
| Testing | **Vitest** (unit/integration) + **Playwright** (E2E smoke) | Covers the required test matrix incl. full-workflow smoke test. |
| Integrations | **Provider-neutral adapter interfaces** | Accounting/payroll/email/SMS/payments swappable. |

### 3.2 Cross-cutting foundations (built once, used everywhere)

1. **Tenant isolation** — `tenantId` on every tenant-owned row; Prisma client
   extension that injects the tenant filter automatically; requests carry a
   resolved tenant context.
2. **RBAC** — 17 roles from the brief modelled as role + granular permissions;
   a single `authorize(user, action, resource)` gate used by every API route.
3. **Audit log** — an append-only `AuditEvent` table written by a shared helper
   on every state-changing action.
4. **Event/automation bus** — every important action emits a domain event;
   automations subscribe (quote accepted → create job, etc.).
5. **Service + data-access layers** — routes stay thin; business rules live in
   services; all DB access goes through repositories that are tenant-aware.

### 3.3 Proposed target folder structure

```
scaffoldos/
├── prisma/
│   ├── schema.prisma          # tenancy, users, roles, + per-phase models
│   ├── migrations/
│   └── seed.ts                # All Heights Wales tenant + demo data
├── src/
│   ├── app/                   # Next.js routes (office, worker, customer, admin)
│   ├── server/
│   │   ├── auth/              # Auth.js config, session, 2FA-ready
│   │   ├── tenancy/           # tenant context + Prisma isolation extension
│   │   ├── rbac/             # roles, permissions, authorize()
│   │   ├── audit/            # audit log helper
│   │   ├── events/           # domain event bus (automation engine)
│   │   ├── services/         # business logic per domain
│   │   └── db/               # repositories, Prisma client
│   ├── components/            # shared UI (shadcn/ui based)
│   ├── lib/                   # validation (zod), utils, formatting
│   └── modules/              # feature modules (crm, estimator, jobs, …)
├── tests/                     # vitest unit/integration + playwright e2e
└── docs/                      # this audit + per-phase plans
```

---

## 4. Phased Build Plan (aligned to the brief)

The brief's build order is sound and is adopted as-is. Each phase ships the
**smallest complete, tested vertical slice**, then pauses for approval.

| Phase | Scope | Gate |
|---|---|---|
| **1** | Repo audit ✅, architecture, DB schema core, auth, tenancy, permissions | **← current** |
| 2 | CRM, estimator, quotations, digital acceptance | |
| 3 | Jobs, planning, workers, supervisors, attendance | |
| 4 | RAMS, toolbox talks, handovers, digital twins, QR, inspections | |
| 5 | Materials, yard, load sheets, fleet | |
| 6 | Variations, additional hire, invoices, payments, profitability | |
| 7 | Customer portal, documents, notifications, reporting | |
| 8 | AI copilot, automation engine, advanced BI | |
| 9 | Subscriptions, super admin, white-label, integrations | |

---

## 5. Recommended First Implementation Phase (Phase 1)

**Goal:** a running, type-checked, tested application skeleton where a real
user from a real tenant (All Heights Wales) can log in and be correctly scoped
and permission-gated. Nothing more — but everything after it depends on this
being correct.

### 5.1 Phase 1 vertical slice

1. Initialise the Next.js + TypeScript + Tailwind project with tooling
   (ESLint, Prettier, Vitest, Playwright) and scripts.
2. Prisma + PostgreSQL with the **core schema only**:
   - `Tenant`, `User`, `Role`, `Permission`, `UserRole`, `Membership`
     (user↔tenant), `AuditEvent`, `Session`.
3. Auth.js login/logout with sessions; password hashing; 2FA-ready structure.
4. Tenant-isolation Prisma extension + request-scoped tenant context.
5. RBAC: seed the 17 roles + permission set; `authorize()` gate; a protected
   example route proving a Scaffolder cannot see an Owner-only resource.
6. Audit logging on login and role changes.
7. A minimal role-aware shell: login page, empty-state dashboard that greets
   the user by role and tenant (live data, no placeholders).
8. Tests: auth, tenant isolation, permission boundaries, plus a Playwright
   smoke test (login → see scoped dashboard).
9. Seed data: All Heights Wales tenant + one user per key role.

### 5.2 Exact files proposed to change/create first

> These are the concrete first edits. Nothing here builds a feature module yet —
> it establishes the foundation the brief demands before Phase 2.

```
package.json                          # deps + scripts (create)
tsconfig.json                         # strict TS (create)
next.config.ts, tailwind.config.ts    # framework config (create)
.env.example                          # DATABASE_URL, AUTH_SECRET (create)
prisma/schema.prisma                  # core tenancy/auth/RBAC/audit models (create)
prisma/seed.ts                        # All Heights Wales + roles + users (create)
src/server/db/client.ts               # Prisma client + tenant extension (create)
src/server/tenancy/context.ts         # request-scoped tenant resolution (create)
src/server/rbac/roles.ts              # 17 roles + permission definitions (create)
src/server/rbac/authorize.ts          # authorize(user, action, resource) (create)
src/server/auth/config.ts             # Auth.js config, session, hashing (create)
src/server/audit/log.ts               # append-only audit helper (create)
src/app/(auth)/login/page.tsx         # login UI (create)
src/app/(app)/dashboard/page.tsx      # role-aware empty-state dashboard (create)
src/lib/validation.ts                 # shared zod helpers (create)
tests/tenant-isolation.test.ts        # isolation proof (create)
tests/rbac.test.ts                    # permission boundary proof (create)
tests/e2e/smoke.spec.ts               # login → scoped dashboard (create)
```

The existing `AllHeightsWales-ScaffoldPro.zip` placeholder will be removed once
Phase 1 scaffolding lands (its contents carry no reusable logic).

### 5.3 What Phase 1 deliberately does NOT do

- No CRM, estimator, quotes, jobs, or any of Sections 2–27 yet.
- No AI features (Sections 22–23) — the brief mandates these come last.
- No live billing (Section 26 explicitly defers this).

---

## 6. Key Principles Carried Through Every Phase

- Every important action updates related records, statuses, timelines,
  notifications, dashboard figures, and audit logs.
- No placeholder pages, dead buttons, or fake workflows.
- AI may **draft, summarise, and flag** — never approve RAMS, inspections,
  handovers, or financial/safety-critical records. A competent human approves.
- Tenant data is never exposed across companies.
- Loading, empty, and error states are standard, not afterthoughts.

---

## 7. Recommendation / Next Step

The foundation choice (Next.js + PostgreSQL + Prisma + Auth.js, with tenancy,
RBAC, and audit logging built in from the first commit) is the lowest-risk path
to the full brief and directly supports the multi-tenant SaaS goal.

**Awaiting approval to begin Phase 1** (foundation vertical slice above). On
approval, Phase 1 will be implemented as a single tested slice, type-checked,
with the isolation and permission tests passing, then summarised for review
before Phase 2.
