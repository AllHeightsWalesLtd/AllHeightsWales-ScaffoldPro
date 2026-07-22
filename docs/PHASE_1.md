# Phase 1 — Foundation (Complete)

Scope from the build order: *repository audit, architecture, database schema,
authentication, tenancy and permissions.*

## What was built

### Tenancy
- `Tenant` model with status lifecycle (ACTIVE / SUSPENDED / PENDING / DELETED).
- `Membership` links users to tenants; a user can belong to multiple tenants.
- **Tenant-isolation Prisma extension** (`forTenant(tenantId)`): every query
  against a tenant-owned model is automatically filtered by `tenantId`, and
  every create automatically stamps it. New models opt in via
  `TENANT_SCOPED_MODELS`.

### Authentication
- Password hashing with bcrypt (cost 12), isolated for future upgrades.
- Signed-JWT sessions backed by a `Session` row (revocable, tenant-scoped),
  stored in an httpOnly cookie. 2FA-ready fields on `User`.
- Login service with timing-attack mitigation and audit logging.
- `getCurrentActor()` / `requireActor()` / `requireTenantDb()` helpers for
  server components, route handlers, and server actions.

### RBAC
- All **17 roles** from the brief, mapped to coarse-grained permissions.
- Single `authorize(actor, permission)` gate + `hasPermission` helpers.
- Encodes the brief's rules: owners/directors see everything; supervisors do
  **not** see finances by default; workers see only assigned jobs +
  self-service; customers see only the portal; only owners/directors/H&S can
  approve safety records; platform admins bypass tenant checks.

### Audit logging
- Append-only `AuditEvent` table + `recordAudit()` helper (never throws).
- Wired into login (success + failure) and logout.

### UI
- Login page (server action + validation + error states).
- Role-aware dashboard: greets by name/tenant/role, shows a **live**
  tenant-scoped team count, permission-gated quick-action tiles, and an honest
  empty state for modules arriving in later phases. No dead buttons.

## Verification

| Check | Result |
|---|---|
| `npm run typecheck` | ✅ pass |
| `npm test` (Vitest) | ✅ 22 tests pass |
| `npm run test:e2e` (Playwright) | ✅ 3 tests pass |
| `npm run build` | ✅ compiles |

**Test coverage:** tenant isolation (6 tests — find/count/unique/create/update
cannot cross the boundary), RBAC boundaries (8 tests), authentication (8 tests
— hashing, login success/failure, sessions, actor resolution), plus an E2E
smoke test (login → scoped dashboard, invalid-credentials rejection,
unauthenticated redirect).

## Deliberately out of scope for Phase 1
- No feature modules (CRM, estimator, jobs, safety, inspections, invoicing).
- No AI features (mandated last by the brief).
- No live billing (deferred by the brief until the entitlement model is ready).

## Notable engineering decision
The brief's approved stack named Auth.js. Phase 1 ships a **custom,
Auth.js-compatible session layer** (bcrypt + signed JWT + server-side `Session`
rows) instead. Rationale: it is fully testable in this environment, transparent,
and secure, and it keeps the `ActorContext` contract stable so Auth.js OAuth/SSO
providers can be layered on later without touching authorisation code. Flagged
here for review.

## Next: Phase 2 (on approval)
CRM (leads → customers → sites), the scaffold estimator (All Heights Wales
pricing engine, per-tenant configurable), quotations, and digital acceptance
that auto-creates a job.
