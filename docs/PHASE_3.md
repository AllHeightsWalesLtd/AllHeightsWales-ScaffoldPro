# Phase 3 — Operations Core (Complete)

Scope: *jobs, resource planning, workforce, attendance, supervisor portal, and
the live job dashboard* — everything needed to plan and run live scaffold jobs.

## The workflow (verified end to end)

```
Quote Accepted → Job Created → Scheduled → Crew Allocated → Vehicle Allocated
→ Worker Clocks In → Supervisor Updates Progress → Job Completed
```

Every status change and key action appends a **job timeline event**, so each
job reads as a single chronological story alongside the tenant-wide audit log.

## Completed features

### Job management
- Jobs carry customer, site, quote, status, priority, scheduled start/end,
  supervisor, crew, vehicles, materials, photos, progress, timeline, and
  attendance.
- Operational status flow: Awaiting Scheduling → Scheduled → In Progress →
  Paused → Completed → On Hire → Dismantle Requested → Dismantle Scheduled →
  Dismantled → Closed. Every transition writes a timeline event and audit entry.
- **Live job dashboard** with progress bar, crew/vehicle/material allocation,
  attendance, site photos, full timeline, and inspection/profitability
  placeholders for later phases.

### Resource planning
- Planning board with **day / week / month** views showing scheduled jobs, their
  crew/vehicles/supervisor, and an "awaiting scheduling" backlog.
- **Automatic warnings**: double-booked workers, double-booked vehicles, missing
  supervisor, missing materials, and worker holiday clashes — computed on both
  allocation (non-blocking) and the board.
- Drag-and-drop rescheduling is intentionally deferred until the scheduling and
  conflict rules are proven (per the product plan); scheduling is done per-job.

### Workforce
- Employee records with role, employment status, hourly rate, emergency
  contacts, and optional login link (for the worker/supervisor portal).
- Qualifications (CISRS / CSCS / training / medical) with expiry tracking and a
  **"expiring soon" alert** on the Workers page.
- Holiday / absence records that feed planning conflict detection.

### Attendance
- GPS-ready clock in / clock out, breaks, and manual corrections (managers only,
  always audited with before/after values).
- Attendance history and **payroll-export-ready** net-hours aggregation per
  employee (gross time minus completed breaks).

### Supervisor / worker portal
- "My Jobs" portal listing jobs a person supervises or is allocated to.
- Supervisors manage crews, record progress, upload photos, and approve/record
  attendance from the job dashboard.

### Fleet (lightweight)
- Vehicle records for allocation and double-booking checks. Full fleet
  management (MOT, tax, service, defects, fuel) arrives in Phase 5.

## Database changes
New enums: `JobPriority`, `EmploymentStatus`, `QualificationType`, `AbsenceType`,
`AbsenceStatus`, `AttendanceStatus`; new `JobStatus` values (`AWAITING_SCHEDULING`,
`PAUSED`, `COMPLETED`). New models: `Employee`, `Qualification`,
`EmployeeAbsence`, `Crew`, `CrewMember`, `Vehicle`, `JobAssignment`,
`VehicleAssignment`, `JobMaterial`, `JobTimelineEvent`, `JobPhoto`,
`AttendanceRecord`, `BreakPeriod`. `Job` extended with priority, scheduled
dates, supervisor, and progress. All new models registered in
`TENANT_SCOPED_MODELS`. Migration: `20260722200012_phase3_operations_core`.

## API routes / server actions
Server actions back every operation (no placeholder buttons): schedule, allocate
crew/vehicle, set supervisor, add material, update progress, set status, complete
job, clock in/out, add photo (job dashboard); create worker, add qualification,
record absence (workforce); create vehicle (fleet). Services live under
`src/server/{jobs,workforce,fleet,attendance,planning}`.

## UI pages
`/jobs/[id]` (live dashboard), `/planning`, `/workers`, `/workers/new`,
`/workers/[id]`, `/fleet`, `/attendance`, `/supervisor`. Dashboard and nav
updated for operations.

## Tests added
- **operations.test.ts (6)** — full ops workflow; worker double-booking, holiday
  clash, and missing supervisor/materials warnings; permission boundaries.
- **attendance.test.ts (4)** — net-hours with breaks, audited manual correction,
  payroll aggregation.
- **e2e/operations.spec.ts** — schedule → crew → vehicle → clock in/out →
  progress → complete driven through the browser.

Totals: **53 unit/integration tests** and **5 Playwright E2E tests** pass;
`tsc --noEmit` clean; `next build` compiles.

## Remaining work before Phase 4
- Drag-and-drop planning (deferred by design until conflict rules proven).
- Job photos currently store data URLs; the storage-service abstraction should
  replace this when document management lands (Phase 7).
- Crews are modelled (reusable teams) but the UI allocates individuals; a
  "allocate whole crew" shortcut can follow.

## Next: Phase 4
RAMS, toolbox talks, handovers, scaffold digital twins, QR scafftags, and
inspections — building on the job and workforce foundations delivered here.
