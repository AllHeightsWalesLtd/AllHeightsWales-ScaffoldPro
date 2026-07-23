import Link from "next/link";
import { requireActor } from "@/server/auth/current";
import { liveOperations } from "@/server/operations/liveops";
import { fleetAlerts } from "@/server/fleet/vehicles";
import { plantInspectionAlerts } from "@/server/fleet/plant";
import { hasPermission } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { PageHeader, Card, Badge } from "@/components/ui";
import { formatMoney, formatDate, humanize } from "@/lib/format";

export default async function OperationsPage() {
  const actor = await requireActor();
  const [ops, fleet, plant] = await Promise.all([
    liveOperations(actor),
    fleetAlerts(actor),
    plantInspectionAlerts(actor),
  ]);
  const canFinance = hasPermission(actor, PERMISSIONS.FINANCE_VIEW);

  return (
    <div>
      <PageHeader title="Live operations" subtitle="Company-wide, real-time" />

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Jobs running" value={ops.jobsRunning} />
        <Stat label="Workers on site" value={ops.workersOnSite} />
        <Stat label="Vehicles on site" value={ops.vehiclesOnSite} />
        <Stat label="Materials allocated" value={ops.materialsAllocatedLines} />
        <Stat label="Materials missing" value={ops.materialsMissing} tone={ops.materialsMissing ? "red" : "green"} />
        <Stat label="Equipment due back" value={ops.equipmentDueBack} />
        <Stat label="Fleet available" value={`${ops.fleet.available}/${ops.fleet.total}`} />
        <Stat label="Low stock lines" value={ops.lowStock} tone={ops.lowStock ? "amber" : "green"} />
        <Stat label="Critical alerts" value={ops.criticalAlerts} tone={ops.criticalAlerts ? "red" : "green"} />
        <Stat label="Compliance alerts" value={ops.complianceAlerts} tone={ops.complianceAlerts ? "amber" : "green"} />
        {canFinance ? <Stat label="Profit today" value={formatMoney(ops.profitToday)} /> : <Stat label="Outstanding quotes" value={ops.outstandingQuotes} />}
        {canFinance ? <Stat label="Profit this week" value={formatMoney(ops.profitThisWeek)} /> : <Stat label="Quote pipeline" value={formatMoney(ops.outstandingQuotesValue)} />}
      </div>

      {canFinance ? (
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Outstanding quotes" value={ops.outstandingQuotes} />
          <Stat label="Quote pipeline" value={formatMoney(ops.outstandingQuotesValue)} />
          <Stat label="Outstanding invoices" value="—" />
          <div className="col-span-2 flex items-center text-xs text-slate-400 sm:col-span-2">Invoicing &amp; payments arrive in Phase 6.</div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Fleet alerts</h2>
          {fleet.length === 0 ? <p className="text-sm text-slate-400">All clear.</p> : (
            <ul className="space-y-1 text-sm">
              {fleet.map((a, i) => (
                <li key={i} className="flex justify-between">
                  <Link href={`/fleet/${a.vehicleId}`} className="text-brand-700 hover:underline">{a.registration}</Link>
                  <Badge tone="amber">{a.issue}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Plant inspections due</h2>
          {plant.length === 0 ? <p className="text-sm text-slate-400">All clear.</p> : (
            <ul className="space-y-1 text-sm">
              {plant.map((a) => (
                <li key={a.id} className="flex justify-between">
                  <Link href={`/plant/${a.plantItemId ?? ""}`} className="text-brand-700 hover:underline">{a.plant.name}</Link>
                  <Badge tone="amber">{humanize(a.type)} {formatDate(a.dueAt)}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string | number; tone?: string }) {
  return (
    <Card>
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`mt-1 text-xl font-bold ${tone === "red" ? "text-red-600" : tone === "amber" ? "text-amber-600" : tone === "green" ? "text-emerald-600" : ""}`}>{value}</p>
    </Card>
  );
}
