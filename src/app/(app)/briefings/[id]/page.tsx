import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActor } from "@/server/auth/current";
import { getBriefing } from "@/server/safety/briefings";
import { listEmployees } from "@/server/workforce/employees";
import { hasPermission } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { PageHeader, Card, Badge } from "@/components/ui";
import { formatDateTime, humanize } from "@/lib/format";
import { SignBriefingPanel } from "./SignBriefingPanel";

export default async function BriefingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const actor = await requireActor();
  const data = await getBriefing(actor, id);
  if (!data) notFound();
  const { briefing, signatures } = data;

  const canSign = hasPermission(actor, PERMISSIONS.SELF_SERVICE) || hasPermission(actor, PERMISSIONS.SAFETY_MANAGE);
  const employees = canSign
    ? (await listEmployees(actor)).map((e) => ({ id: e.id, name: `${e.firstName} ${e.lastName}` }))
    : [];

  return (
    <div className="max-w-3xl">
      <PageHeader
        title={briefing.title}
        subtitle={<>{briefing.reference} · <Link href={`/jobs/${briefing.job.id}`} className="text-brand-700 hover:underline">{briefing.job.reference}</Link></>}
        action={<Badge>{humanize(briefing.type)}</Badge>}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Content</h2>
          <p className="whitespace-pre-wrap text-sm text-slate-700">{briefing.content}</p>
          <p className="mt-3 text-xs text-slate-400">Delivered {formatDateTime(briefing.deliveredAt)}</p>
        </Card>

        <Card>
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Attendance ({signatures.length})</h2>
          {signatures.length === 0 ? (
            <p className="mb-3 text-sm text-slate-400">No one has signed yet.</p>
          ) : (
            <ul className="mb-3 space-y-1 text-sm">
              {signatures.map((s) => (
                <li key={s.id} className="flex justify-between">
                  <span>✍ {s.signerName}</span>
                  <span className="text-xs text-slate-400">{formatDateTime(s.signedAt)}</span>
                </li>
              ))}
            </ul>
          )}
          {canSign ? <div className="border-t border-slate-100 pt-3"><SignBriefingPanel briefingId={briefing.id} employees={employees} /></div> : null}
        </Card>
      </div>
    </div>
  );
}
