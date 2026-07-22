# Phase 2 — Commercial Workflow (Complete)

Scope: *CRM, estimator, quotations, and digital acceptance* — the first
production-quality vertical slice of ScaffoldOS.

## The workflow (fully connected, no duplicate data entry)

```
Lead → Customer → Site → Estimate → Quote → Sent → Viewed
     → Digital Acceptance (signature) → Job (created automatically)
```

Every step is wired to the next and updates related records, statuses,
timelines, tasks, and the audit log. Verified end to end by both a service-level
integration test and a browser E2E test.

## What was built

### CRM
- **Leads** with the nine pipeline stages from the brief, a pipeline summary
  (count + value per stage), lead → customer conversion (carries contact
  details across — no re-keying), and stage transitions that stamp won/lost.
- **Customers**, **contacts**, and **sites** with full detail pages.
- **Notes** (polymorphic, on any entity) and **tasks / follow-up reminders**
  (auto-created when a quote is sent and when one is accepted).

### Scaffold estimator (`src/server/estimator/pricing.ts`)
- A pure, deterministic, **tenant-configurable** pricing engine implementing the
  All Heights Wales rates exactly:
  - Metre bands: £22.50 (≤2 lifts) / £25 (2–4) / £30 (4–8) / £35 (8+).
  - Tower bands (cumulative): £100/lift (1–2), £150 (3–8), £200 thereafter.
  - £200 minimum charge; 12 weeks hire included; 20% per further 4-week period.
- Computes line items, net/VAT/total, estimated cost, gross profit, gross
  margin, a confidence heuristic, and assumptions.
- Bands and rates are stored per tenant (`PricingConfig`) and editable at
  **Settings → Pricing**. A live estimator UI previews pricing as you type.
- AI note: the engine is deterministic; any future AI suggestions must pass
  through it and be human-reviewed (surfaced in the UI copy).

### Quotations + digital acceptance
- Quotes built from an estimate, with **immutable version history**
  (`QuoteVersion` snapshots), status lifecycle (Draft → Sent → Viewed →
  Accepted/Declined/Expired), validity dates, PO references, and a **branded,
  public acceptance page** reachable by opaque token (no login).
- **Digital acceptance with a signature pad**: the customer signs on a canvas;
  acceptance is transactional and automatically:
  - records the signature + IP/user-agent,
  - marks the quote ACCEPTED,
  - **creates the Job** (with contract value and scope),
  - advances the linked lead to WON,
  - raises an office "schedule this job" task,
  - writes audit events.
- Double-acceptance and expired/declined quotes are rejected.

### Jobs (Phase 2 slice)
- Jobs are created only via quote acceptance, with the full status enum ready
  for Phase 3 scheduling. List + detail pages link back to customer and quote.

## Data model added
`NumberSequence`, `PricingConfig`, `Customer`, `Contact`, `Site`, `Lead`,
`Note`, `Attachment`, `Task`, `Estimate`, `Quote`, `QuoteVersion`,
`QuoteAcceptance`, `Job` — all tenant-owned and registered in
`TENANT_SCOPED_MODELS`. Human-friendly references (LEAD-0001, QUO-0001, …) via
an atomic per-tenant counter. Tenant branding fields added for quotes.

## Verification

| Check | Result |
|---|---|
| `npm run typecheck` | ✅ pass |
| `npm test` (Vitest) | ✅ 43 tests pass |
| `npm run test:e2e` (Playwright) | ✅ 4 tests pass |
| `npm run build` | ✅ compiles (20 routes) |

New tests this phase:
- **Pricing (17)** — every All Heights Wales rate, minimum charge, additional
  hire, discounts, VAT, profit/margin, manual override, confidence.
- **Workflow (4)** — lead→customer→estimate→quote→acceptance→job end to end;
  double-accept rejection; cross-tenant isolation of quotes/jobs; permission
  denial without CRM manage.
- **E2E workflow** — the whole chain driven through the browser, including
  drawing a signature and confirming the job was created.

## Isolation & security notes
- The tenant-isolation extension was hardened: unique writes (`update`/
  `delete`/`upsert`) now keep the unique key at the top level and add `tenantId`
  as an additional filter (Prisma rejects `AND`-wrapped unique where clauses).
- Multi-step atomic flows (quote acceptance → job) use explicit transactions
  with explicit `tenantId`, since transaction clients are not auto-scoped.

## Notably out of scope (per instructions)
Planning, workers, RAMS, toolbox talks, inspections — deferred to Phase 3+.
Quote PDF export renders from the branded HTML acceptance page for now; a
dedicated PDF generator can follow without touching the workflow.

## Next: Phase 3 (on approval)
Jobs, planning & resource scheduling, workers, supervisors, and attendance.
