import { requireActor } from "@/server/auth/current";
import { listVehicles } from "@/server/fleet/vehicles";
import { hasPermission } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { PageHeader, Card, EmptyState, Badge } from "@/components/ui";
import { VehicleForm } from "./VehicleForm";

export default async function FleetPage() {
  const actor = await requireActor();
  const vehicles = await listVehicles(actor);
  const canManage = hasPermission(actor, PERMISSIONS.FLEET_MANAGE);

  return (
    <div>
      <PageHeader title="Fleet" subtitle="Vehicles available for allocation" />

      {canManage ? (
        <Card className="mb-4">
          <h2 className="mb-3 text-sm font-semibold text-slate-700">Add a vehicle</h2>
          <VehicleForm />
        </Card>
      ) : null}

      {vehicles.length === 0 ? (
        <EmptyState title="No vehicles yet" hint="Add vehicles so they can be allocated to jobs." />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Ref</th>
                <th className="px-4 py-3">Registration</th>
                <th className="px-4 py-3">Make / Model</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Available</th>
              </tr>
            </thead>
            <tbody>
              {vehicles.map((v) => (
                <tr key={v.id} className="border-b border-slate-100">
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">{v.reference}</td>
                  <td className="px-4 py-3 font-medium">{v.registration}</td>
                  <td className="px-4 py-3 text-slate-600">{[v.make, v.model].filter(Boolean).join(" ") || "—"}</td>
                  <td className="px-4 py-3 text-slate-600">{v.type ?? "—"}</td>
                  <td className="px-4 py-3">
                    <Badge tone={v.available ? "green" : "red"}>{v.available ? "Yes" : "No"}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <p className="mt-3 text-xs text-slate-400">
        Full fleet management (MOT, tax, service schedules, defects, fuel) arrives in Phase 5.
      </p>
    </div>
  );
}
