# Phase 5 — Operations Intelligence (Complete)

The operational layer that powers every scaffold job: full material management,
load sheets, digital yard, fleet, plant, procurement, forecasting, cost
tracking, a company-wide live dashboard, and event-driven automations — all
integrated with Jobs, Workforce, Safety, CRM and the Estimator.

## The workflow (verified end to end)

```
Estimate → Quote → Job → Materials Reserved (on schedule) → Load Sheet Created →
Vehicle Assigned → Crew Assigned → Materials Loaded → Job Complete →
Materials Returned → Inventory Updated → Profit Calculated → Fleet Updated →
Compliance Updated
```

## Completed features

### Complete material management
- Stock lines per material type (standards, ledgers, transoms, boards, fittings,
  gates, ladders, netting, …) each with a unique asset ID, **QR code**,
  category, and quantity buckets: **current / available / allocated / damaged /
  in-repair**, plus min level, replacement cost, supplier and location.
- **Append-only movement ledger** — every quantity change (receipt, reserve,
  release, load, return, damage, repair, write-off, adjust) is recorded, so
  buckets can never drift. Availability is always derived.

### Load sheets
- Built from a job's reserved materials; assigned to a vehicle/driver; loaded
  out; returned. Returns route good stock back to available, quarantine damaged,
  and write off missing — straight into inventory via the ledger. Missing items
  raise a yard task.

### Digital yard
- Live dashboard: stock lines, low-stock, damaged, in-repair, load-prep queue,
  returns queue, total stock value, instant asset search, and the forecast.

### Fleet management
- Vehicles with mileage, MOT/tax/insurance, service dates, driver, defects,
  daily checks, and fuel logs. A critical defect takes a vehicle off the road;
  double-booking is already prevented (Phase 3). Fleet alerts surface expiries.

### Plant & equipment
- Forklifts, generators, lifting gear with **LOLER / PUWER / service /
  calibration / PAT** inspections, certificates, auto-rescheduling, and expiry
  alerts. A failed inspection takes the item out of service.

### Procurement
- Suppliers, purchase orders, and deliveries. **Receiving a PO increments stock
  through the ledger.** Outstanding orders and order value tracked.

### Material forecasting (operational intelligence)
- A deterministic, explainable projection of stock needs from upcoming scheduled
  jobs vs availability — flagging shortages, idle stock, recommended purchases
  and estimated spend. Recommendations always require human review before
  ordering (LLM enhancement can layer on in Phase 8).

### Cost tracking / live profitability
- Each job computes revenue, expected cost, and **actual** labour (attendance ×
  rate), fuel, and material damage/loss — giving actual profit, margin, and
  cost variance. Surfaced on the job page (finance-gated).

### Live operations dashboard
- Company-wide: jobs running, workers on site, vehicles on site, materials
  allocated/missing, equipment due back, fleet status, low stock, critical &
  compliance alerts, profit today/this week, outstanding quotes/pipeline.

### Automations
- **Reserve materials when a job is scheduled**; **release them on dismantle** —
  both wired into job operations. Shortages create yard tasks; missing returns
  create tasks. Every action updates job timelines and the audit log.

## Database changes
New enums: `StockCategory`, `StockInspectionStatus`, `StockMovementType`,
`LoadSheetStatus`, `PurchaseOrderStatus`, `PlantType`, `PlantInspectionType`,
`PlantInspectionStatus`, `VehicleDefectStatus`. New models: `Supplier`,
`StockItem`, `StockMovement`, `LoadSheet`, `LoadSheetLine`, `PurchaseOrder`,
`PurchaseOrderLine`, `PlantItem`, `PlantInspection`, `VehicleDefect`,
`VehicleCheck`, `FuelLog`. `Vehicle` extended (mileage, fuel, service, value);
`JobMaterial` linked to `StockItem` with reservation; added the `Job ↔ Estimate`
relation. All tenant-owned and registered in `TENANT_SCOPED_MODELS`.

## API routes / server actions
Server actions back every action across yard/stock, load sheets, job logistics,
fleet, plant, and procurement. Services live under `src/server/inventory/*`,
`src/server/fleet/*`, `src/server/jobs/profitability.ts`, and
`src/server/operations/liveops.ts`.

## UI pages
`/operations` (live dashboard), `/yard`, `/stock/[id]` (QR + ledger + adjust),
`/loadsheets` + `/loadsheets/[id]`, `/fleet/[id]`, `/plant` + `/plant/[id]`,
`/procurement`, plus a Materials & Logistics + live-profit panel on the job page.

## Tests added
- **operations-intelligence.test.ts (4)** — the full estimate→…→profit workflow
  with ledger-integrity assertions (RECEIPT/RESERVE/LOAD/RETURN/DAMAGE/WRITE_OFF),
  PO receipt into stock, forecasting, and RBAC.
- **e2e/logistics.spec.ts** — add stock → auto-reserve on schedule → load sheet
  → load → return, plus the live dashboards, driven in-browser.

Totals: **61 unit/integration tests** and **7 Playwright E2E tests** pass;
`tsc --noEmit` clean; `next build` compiles.

## Quality notes
- Tenant isolation, audit logging and the event/movement architecture are
  maintained throughout; no passing tests were broken.
- Forecasting is deterministic and human-reviewed; an LLM layer is a Phase 8
  enhancement, not a placeholder.

## Remaining work before Phase 6
- Outstanding **invoices** on the live dashboard are shown as pending Phase 6.
- Safety/inventory photos still use data URLs pending the Phase 7 storage service.

## Next: Phase 6
Variations & additional hire, invoicing, payments, and full profitability —
building on the cost tracking delivered here.
