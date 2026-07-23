import { notFound } from "next/navigation";
import { requireActor } from "@/server/auth/current";
import { getPlant } from "@/server/fleet/plant";
import { hasPermission } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { PageHeader, Card, Badge, SubmitButton } from "@/components/ui";
import { formatDate, humanize } from "@/lib/format";
import { scheduleInspectionAction, completeInspectionAction } from "../actions";

const INSPECTION_TYPES = ["LOLER", "PUWER", "SERVICE", "CALIBRATION", "PAT"];

export default async function PlantDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const actor = await requireActor();
  const plant = await getPlant(actor, id);
  if (!plant) notFound();
  const canManage = hasPermission(actor, PERMISSIONS.FLEET_MANAGE);

  return (
    <div className="max-w-3xl">
      <PageHeader
        title={plant.name}
        subtitle={`${plant.reference} · ${humanize(plant.type)}${plant.serialNumber ? ` · ${plant.serialNumber}` : ""}`}
        action={<Badge tone={plant.available ? "green" : "red"}>{plant.available ? "Available" : "Out of service"}</Badge>}
      />

      <Card>
        <h2 className="mb-3 text-sm font-semibold text-slate-700">Inspections & certificates</h2>
        {plant.inspections.length === 0 ? <p className="mb-3 text-sm text-slate-400">None scheduled.</p> : (
          <ul className="mb-3 space-y-1 text-sm">
            {plant.inspections.map((i) => (
              <li key={i.id} className="flex items-center justify-between rounded-lg border border-slate-100 p-2">
                <span>
                  <Badge>{humanize(i.type)}</Badge>{" "}
                  {i.status === "SCHEDULED" ? `Due ${formatDate(i.dueAt)}` : `${humanize(i.status)} ${i.inspectedAt ? formatDate(i.inspectedAt) : ""}`}
                  {i.certificateRef ? ` · Cert ${i.certificateRef}` : ""}
                </span>
                {canManage && i.status === "SCHEDULED" ? (
                  <form action={completeInspectionAction} className="flex gap-1">
                    <input type="hidden" name="plantItemId" value={plant.id} />
                    <input type="hidden" name="inspectionId" value={i.id} />
                    <input name="certificateRef" placeholder="Cert ref" className="w-24 rounded border border-slate-300 px-2 py-1 text-xs" />
                    <button name="passed" value="yes" className="rounded bg-emerald-600 px-2 py-1 text-xs font-semibold text-white">Pass</button>
                    <button name="passed" value="no" className="rounded bg-red-600 px-2 py-1 text-xs font-semibold text-white">Fail</button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {canManage ? (
          <form action={scheduleInspectionAction} className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
            <input type="hidden" name="plantItemId" value={plant.id} />
            <select name="type" className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm">
              {INSPECTION_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <input name="dueAt" type="date" required className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
            <SubmitButton variant="secondary">Schedule</SubmitButton>
          </form>
        ) : null}
      </Card>
    </div>
  );
}
