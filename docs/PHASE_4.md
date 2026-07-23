# Phase 4 — Safety, Compliance & Digital Twin (Complete)

The heart of ScaffoldOS: RAMS, toolbox talks, handovers, the scaffold digital
twin, QR scafftags, inspections, defects, and a live compliance dashboard —
all integrated with Phase 3 jobs, workforce and attendance.

## The workflow (verified end to end)

```
Job → RAMS Generated → Approved → Workers Sign → Toolbox Talk Signed →
Handover Completed → Digital Twin Created → QR Generated → Initial Inspection →
Completed (next auto-scheduled) → Defect Raised (non-compliant) →
Defect Closed → Scaffold Compliant
```

Every safety action appends job and/or scaffold timeline events and writes an
audit entry. Signatures are captured for every sign-off.

## Completed features

### RAMS
- Reusable templates → job-specific documents with **immutable version history**
  (previous versions are never overwritten).
- Draft → submit → **supervisor/owner approval** (with signature; AI never
  approves) → **worker acknowledgement** (workers sign the approved version).
- Full risk-assessment table + method statement + PPE.

### Toolbox talks & site inductions
- Delivered against a job, optionally linked to RAMS; workers sign digitally;
  attendance, date/time, and supervisor captured.

### Digital handover → digital twin
- Handover captures the **customer signature** and, in one transaction,
  **creates the Scaffold Digital Twin**, starts the hire, schedules the initial
  inspection, and advances the job to On Hire.

### Scaffold Digital Twin
- Permanent record: unique ID, QR token, customer, address, type, dimensions,
  lifts, supervisor, crew, materials, handover, inspection history, defects,
  hire dates, status, timeline, and (finance-gated) contract value. Everything
  about a scaffold is discoverable from this one record.

### QR scafftags
- A real QR code (SVG) encodes the scaffold's public URL. **Public scan reveals
  only safe, approved information** (reference, type, status, last/next
  inspection, safe-to-use flag) — never crew, finance, or internal data.
  Office/supervisors see the full record.

### Inspections
- Initial, 7-day, post-alteration, post-severe-weather, defect-follow-up and
  customer-requested types. Checklist, result, notes, inspector signature.
- **Completing an inspection automatically schedules the next 7-day inspection**
  and raises any defects found. Overdue is date-based (daily cadence).

### Defects & corrective actions
- Minor / major / critical, with description, severity, responsible person,
  target date, resolution, corrective actions, and full audit history.
- An open major/critical defect makes the scaffold **non-compliant** until
  resolved; closing it restores compliance automatically.

### Compliance dashboard (live)
- Inspections due / overdue, outstanding & critical defects, RAMS outstanding,
  toolbox talks outstanding, workers unsigned, expiring qualifications, and
  scaffold-status counts. (Live weather alerts arrive with Phase 9 integrations.)

## Database changes
New enums: `SignatureKind`, `BriefingType`, `RamsStatus`, `ScaffoldStatus`,
`InspectionType`, `InspectionStatus`, `InspectionResult`, `DefectSeverity`,
`DefectStatus`. New models: `Signature` (polymorphic), `SafetyPhoto`
(polymorphic), `RamsTemplate`, `RamsDocument`, `RamsVersion`, `SafetyBriefing`,
`Handover`, `Scaffold`, `ScaffoldTimelineEvent`, `Inspection`, `Defect`,
`CorrectiveAction`. All tenant-owned and registered in `TENANT_SCOPED_MODELS`.
Migration: `20260722200012…` + `…phase4_safety_compliance_digital_twin`.
Dependency added: `qrcode` (pure JS, server-side SVG generation).

## API routes / server actions
Server actions back every action: generate/submit/approve/sign RAMS; create/sign
toolbox talks; complete handover; schedule/complete inspections; raise/close
defects and add corrective actions; upload safety photos. Services live under
`src/server/safety/{signatures,rams,briefings,handover,scaffold,inspections,defects,compliance,photos}`.

## UI pages
`/jobs/[id]` safety pack (generate RAMS, toolbox, handover link, twin link);
`/rams/[id]`; `/briefings/[id]`; `/jobs/[id]/handover`; `/scaffolds`;
`/scaffolds/[id]` (twin + QR); `/scaffold/[token]` (public QR view);
`/inspections/[id]`; `/compliance`. Nav updated with Scaffolds & Compliance.

## Tests added
- **safety.test.ts (4)** — the full RAMS→…→compliant chain; approval gating of
  worker signatures; RBAC (labourer cannot approve/raise); live compliance.
- **e2e/safety.spec.ts** — the entire safety workflow driven through the browser
  with drawn signatures at each sign-off.

Totals: **57 unit/integration tests** and **6 Playwright E2E tests** pass;
`tsc --noEmit` clean; `next build` compiles.

## Quality notes
- Every record is tenant-isolated; every action audited; timelines update
  automatically. Existing architecture maintained; no passing tests broken.
- AI never approves RAMS, inspections, handovers or safety-critical records — a
  competent authorised human signs. (AI drafting/summarising arrives in Phase 8.)

## Remaining work before Phase 5
- Safety photos store data URLs (storage-service abstraction lands with document
  management in Phase 7).
- Drag-and-drop planning still deferred (from Phase 3).
- Live weather alerts await external integrations (Phase 9).

## Next: Phase 5
Materials, yard, load sheets, and full fleet management — feeding the materials
allocation and vehicle checks already surfaced on jobs.
