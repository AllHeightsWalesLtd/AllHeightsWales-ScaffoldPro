import Link from "next/link";
import { requireActor } from "@/server/auth/current";
import { listPlant, plantInspectionAlerts } from "@/server/fleet/plant";
import { hasPermission } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { PageHeader, Card, EmptyState, Badge, SubmitButton } from "@/components/ui";
import { formatDate, humanize } from "@/lib/format";
import { createPlantAction } from "./actions";

const PLANT_TYPES = ["FORKLIFT", "GENERATOR", "LIFTING_EQUIPMENT", "POWER_TOOL", "TELEHANDLER", "OTHER"];

export default async function PlantPage() {
  const actor = await requireActor();
  const [items, alerts] = await Promise.all([listPlant(actor), plantInspectionAlerts(actor)]);
  const canManage = hasPermission(actor, PERMISSIONS.FLEET_MANAGE);

  return (
    <div>
      <PageHeader title="Plant & equipment" subtitle="LOLER / PUWER / service / calibration" />

      {alerts.length > 0 ? (
        <Card className="mb-4 border-amber-200 bg-amber-50">
          <h2 className="mb-1 text-sm font-semibold text-amber-800">Inspections due</h2>
          <ul className="space-y-0.5 text-sm text-amber-800">
            {alerts.map((a) => <li key={a.id}>{a.plant.name}: {humanize(a.type)} due {formatDate(a.dueAt)}</li>)}
          </ul>
        </Card>
      ) : null}

      {canManage ? (
        <Card className="mb-4">
          <h2 className="mb-3 text-sm font-semibold text-slate-700">Add plant item</h2>
          <form action={createPlantAction} className="flex flex-wrap items-end gap-2">
            <select name="type" className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm">
              {PLANT_TYPES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}
            </select>
            <input name="name" placeholder="Name" required className="w-44 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
            <input name="serialNumber" placeholder="Serial" className="w-32 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
            <input name="location" placeholder="Location" className="w-32 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
            <SubmitButton variant="secondary">Add</SubmitButton>
          </form>
        </Card>
      ) : null}

      {items.length === 0 ? (
        <EmptyState title="No plant yet" hint="Add forklifts, generators and lifting equipment to track inspections." />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Ref</th><th className="px-4 py-3">Name</th><th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Next inspection</th><th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {items.map((p) => (
                <tr key={p.id} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs text-slate-500"><Link href={`/plant/${p.id}`} className="hover:text-brand-700">{p.reference}</Link></td>
                  <td className="px-4 py-3"><Link href={`/plant/${p.id}`} className="font-medium hover:text-brand-700">{p.name}</Link></td>
                  <td className="px-4 py-3 text-slate-600">{humanize(p.type)}</td>
                  <td className="px-4 py-3">{p.nextInspection ? `${humanize(p.nextInspection.type)} · ${formatDate(p.nextInspection.dueAt)}` : "—"}</td>
                  <td className="px-4 py-3"><Badge tone={p.available ? "green" : "red"}>{p.available ? "Available" : "Out of service"}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
