import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActor } from "@/server/auth/current";
import { getInspection } from "@/server/safety/inspections";
import { DEFAULT_CHECKLIST } from "@/server/safety/inspections";
import { hasPermission } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { PageHeader, Card, Badge } from "@/components/ui";
import { formatDate, formatDateTime, humanize } from "@/lib/format";
import { InspectionForm } from "./InspectionForm";

export default async function InspectionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const actor = await requireActor();
  const data = await getInspection(actor, id);
  if (!data) notFound();
  const { inspection, signatures } = data;
  const canManage = hasPermission(actor, PERMISSIONS.SAFETY_MANAGE);
  const existingChecklist = (inspection.checklist as unknown as { label: string; checked: boolean }[] | null) ?? DEFAULT_CHECKLIST;

  return (
    <div className="max-w-2xl">
      <PageHeader
        title={`Inspection ${inspection.reference}`}
        subtitle={<><Link href={`/scaffolds/${inspection.scaffold.id}`} className="text-brand-700 hover:underline">Scaffold {inspection.scaffold.reference}</Link> · {humanize(inspection.type)}</>}
        action={<Badge tone={inspection.status === "COMPLETED" ? "green" : "amber"}>{humanize(inspection.status)}</Badge>}
      />

      {inspection.status === "COMPLETED" ? (
        <Card>
          <div className="mb-3 flex items-center gap-2">
            <Badge tone={inspection.result === "FAIL" ? "red" : inspection.result === "PASS" ? "green" : "amber"}>
              {inspection.result ? humanize(inspection.result) : "—"}
            </Badge>
            <span className="text-sm text-slate-500">Completed {formatDateTime(inspection.completedAt)}</span>
          </div>
          <ul className="mb-3 space-y-1 text-sm">
            {existingChecklist.map((c, i) => (
              <li key={i} className="flex items-center gap-2">
                <span>{c.checked ? "✅" : "❌"}</span>
                <span className={c.checked ? "" : "text-slate-500"}>{c.label}</span>
              </li>
            ))}
          </ul>
          {inspection.notes ? <p className="text-sm text-slate-600">{inspection.notes}</p> : null}
          {signatures.map((s) => (
            <p key={s.id} className="mt-3 text-sm text-slate-500">Signed by {s.signerName}</p>
          ))}
          {inspection.defects.length > 0 ? (
            <p className="mt-2 text-sm text-red-700">{inspection.defects.length} defect(s) raised.</p>
          ) : null}
        </Card>
      ) : canManage ? (
        <Card>
          <p className="mb-3 text-sm text-slate-500">Scheduled for {formatDate(inspection.scheduledFor)}. Complete the checklist below.</p>
          <InspectionForm inspectionId={inspection.id} scaffoldId={inspection.scaffold.id} items={existingChecklist} />
        </Card>
      ) : (
        <Card><p className="text-sm text-slate-500">Scheduled for {formatDate(inspection.scheduledFor)}.</p></Card>
      )}
    </div>
  );
}
