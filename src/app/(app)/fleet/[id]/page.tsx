import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActor } from "@/server/auth/current";
import { getVehicle } from "@/server/fleet/vehicles";
import { hasPermission } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { PageHeader, Card, Badge, SubmitButton } from "@/components/ui";
import { formatMoney, formatDate, formatDateTime, humanize } from "@/lib/format";
import { reportDefectAction, resolveDefectAction, logCheckAction, logFuelAction, updateVehicleAction } from "./actions";

export default async function VehiclePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const actor = await requireActor();
  const v = await getVehicle(actor, id);
  if (!v) notFound();
  const canManage = hasPermission(actor, PERMISSIONS.FLEET_MANAGE);
  const openDefects = v.defects.filter((d) => d.status !== "RESOLVED");
  const fuelTotal = v.fuelLogs.reduce((s, f) => s + Number(f.cost), 0);

  return (
    <div className="max-w-4xl">
      <PageHeader
        title={v.registration}
        subtitle={`${v.reference} · ${[v.make, v.model].filter(Boolean).join(" ") || "Vehicle"}`}
        action={<Badge tone={v.available ? "green" : "red"}>{v.available ? "Available" : "Off road"}</Badge>}
      />

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Mileage" value={v.mileage != null ? v.mileage.toLocaleString() : "—"} />
        <Stat label="MOT" value={v.motExpiry ? formatDate(v.motExpiry) : "—"} />
        <Stat label="Open defects" value={openDefects.length} tone={openDefects.length ? "red" : "green"} />
        <Stat label="Fuel (logged)" value={formatMoney(fuelTotal)} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Defects</h2>
          {v.defects.length === 0 ? <p className="mb-3 text-sm text-slate-400">None.</p> : (
            <ul className="mb-3 space-y-1 text-sm">
              {v.defects.map((d) => (
                <li key={d.id} className="flex items-center justify-between">
                  <span>{d.description} {d.severity ? <Badge tone={d.severity === "critical" ? "red" : "amber"}>{d.severity}</Badge> : null}</span>
                  {canManage && d.status !== "RESOLVED" ? (
                    <form action={resolveDefectAction}>
                      <input type="hidden" name="defectId" value={d.id} />
                      <input type="hidden" name="vehicleId" value={v.id} />
                      <button className="text-xs text-emerald-600 hover:underline">Resolve</button>
                    </form>
                  ) : <Badge tone="green">Resolved</Badge>}
                </li>
              ))}
            </ul>
          )}
          <form action={reportDefectAction} className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
            <input type="hidden" name="vehicleId" value={v.id} />
            <input name="description" placeholder="Defect" required className="flex-1 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
            <select name="severity" className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm">
              <option value="minor">Minor</option><option value="major">Major</option><option value="critical">Critical</option>
            </select>
            <SubmitButton variant="secondary">Report</SubmitButton>
          </form>
        </Card>

        <Card>
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Daily checks & fuel</h2>
          <form action={logCheckAction} className="mb-3 flex flex-wrap gap-2">
            <input type="hidden" name="vehicleId" value={v.id} />
            <input name="mileage" type="number" placeholder="Mileage" className="w-28 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
            <select name="passed" className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"><option value="yes">Pass</option><option value="no">Fail</option></select>
            <SubmitButton variant="secondary">Log check</SubmitButton>
          </form>
          <form action={logFuelAction} className="mb-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
            <input type="hidden" name="vehicleId" value={v.id} />
            <input name="cost" type="number" step="0.01" placeholder="£ cost" required className="w-24 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
            <input name="litres" type="number" step="0.01" placeholder="litres" className="w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
            <SubmitButton variant="secondary">Log fuel</SubmitButton>
          </form>
          <ul className="space-y-1 text-xs text-slate-500">
            {v.checks.slice(0, 3).map((c) => <li key={c.id}>Check {formatDateTime(c.checkedAt)} — {c.passed ? "pass" : "fail"}</li>)}
            {v.fuelLogs.slice(0, 3).map((f) => <li key={f.id}>Fuel {formatMoney(Number(f.cost))} {formatDate(f.filledAt)}</li>)}
          </ul>
        </Card>
      </div>

      {canManage ? (
        <Card className="mt-4">
          <h2 className="mb-3 text-sm font-semibold text-slate-700">Compliance dates</h2>
          <form action={updateVehicleAction} className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <input type="hidden" name="vehicleId" value={v.id} />
            <label className="text-xs text-slate-500">MOT<input name="motExpiry" type="date" defaultValue={v.motExpiry?.toISOString().slice(0, 10)} className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-sm" /></label>
            <label className="text-xs text-slate-500">Tax<input name="taxExpiry" type="date" defaultValue={v.taxExpiry?.toISOString().slice(0, 10)} className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-sm" /></label>
            <label className="text-xs text-slate-500">Insurance<input name="insuranceExpiry" type="date" defaultValue={v.insuranceExpiry?.toISOString().slice(0, 10)} className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-sm" /></label>
            <label className="text-xs text-slate-500">Next service<input name="nextServiceAt" type="date" defaultValue={v.nextServiceAt?.toISOString().slice(0, 10)} className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-sm" /></label>
            <div className="col-span-2 sm:col-span-4"><SubmitButton variant="secondary">Save dates</SubmitButton></div>
          </form>
        </Card>
      ) : null}

      {v.assignments.length > 0 ? (
        <Card className="mt-4">
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Recent jobs</h2>
          <ul className="space-y-1 text-sm">
            {v.assignments.map((a) => <li key={a.id}><Link href={`/jobs/${a.jobId}`} className="text-brand-700 hover:underline">{a.job.reference}</Link> — {formatDate(a.startDate)}</li>)}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string | number; tone?: string }) {
  return (
    <Card>
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`mt-1 text-lg font-bold ${tone === "red" ? "text-red-600" : tone === "green" ? "text-emerald-600" : ""}`}>{value}</p>
    </Card>
  );
}
