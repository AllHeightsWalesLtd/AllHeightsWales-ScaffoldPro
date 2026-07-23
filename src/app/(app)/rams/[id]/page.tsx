import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActor } from "@/server/auth/current";
import { getRams } from "@/server/safety/rams";
import { listEmployees } from "@/server/workforce/employees";
import { hasPermission } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { PageHeader, Card, Badge, SubmitButton } from "@/components/ui";
import { formatDateTime, humanize } from "@/lib/format";
import type { RamsContent } from "@/server/safety/rams";
import { submitRamsAction } from "./actions";
import { ApprovePanel, SignPanel } from "./SignPanels";

export default async function RamsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const actor = await requireActor();
  const data = await getRams(actor, id);
  if (!data || !data.current) notFound();
  const { doc, current, signatures } = data;
  const content = current.content as unknown as RamsContent;
  const canManage = hasPermission(actor, PERMISSIONS.SAFETY_MANAGE);

  const employees = canManage || hasPermission(actor, PERMISSIONS.SELF_SERVICE)
    ? (await listEmployees(actor)).map((e) => ({ id: e.id, name: `${e.firstName} ${e.lastName}` }))
    : [];

  const approvals = signatures.filter((s) => s.kind === "APPROVAL");
  const acks = signatures.filter((s) => s.kind === "ACKNOWLEDGEMENT");

  return (
    <div className="max-w-4xl">
      <PageHeader
        title={doc.title}
        subtitle={<>{doc.reference} · v{doc.currentVersion} · <Link href={`/jobs/${doc.job.id}`} className="text-brand-700 hover:underline">{doc.job.reference}</Link></>}
        action={<Badge tone={doc.status === "APPROVED" ? "green" : doc.status === "AWAITING_APPROVAL" ? "amber" : "slate"}>{humanize(doc.status)}</Badge>}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <h2 className="mb-2 text-sm font-semibold text-slate-700">Risk assessment</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                    <th className="py-2 pr-2">Hazard</th><th className="py-2 pr-2">Who</th><th className="py-2 pr-2">Controls</th><th className="py-2">Rating</th>
                  </tr>
                </thead>
                <tbody>
                  {content.hazards.map((h, i) => (
                    <tr key={i} className="border-b border-slate-100 align-top">
                      <td className="py-2 pr-2 font-medium">{h.hazard}</td>
                      <td className="py-2 pr-2 text-slate-600">{h.whoAtRisk}</td>
                      <td className="py-2 pr-2 text-slate-600">{h.controls}</td>
                      <td className="py-2">{h.riskRating ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card>
            <h2 className="mb-2 text-sm font-semibold text-slate-700">Method statement</h2>
            <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-700">
              {content.methodStatement.map((s) => <li key={s.step}>{s.description}</li>)}
            </ol>
            <p className="mt-3 text-sm"><span className="font-medium">PPE:</span> {content.ppe.join(", ")}</p>
          </Card>
        </div>

        <div className="space-y-4">
          {canManage && doc.status === "DRAFT" ? (
            <Card>
              <h2 className="mb-2 text-sm font-semibold text-slate-700">Approval</h2>
              <form action={submitRamsAction}>
                <input type="hidden" name="ramsId" value={doc.id} />
                <SubmitButton>Submit for approval</SubmitButton>
              </form>
            </Card>
          ) : null}

          {canManage && doc.status === "AWAITING_APPROVAL" ? (
            <Card><ApprovePanel ramsId={doc.id} /></Card>
          ) : null}

          {doc.status === "APPROVED" ? (
            <Card>
              <h2 className="mb-2 text-sm font-semibold text-slate-700">Worker acknowledgement</h2>
              <SignPanel ramsId={doc.id} employees={employees} />
            </Card>
          ) : null}

          <Card>
            <h2 className="mb-2 text-sm font-semibold text-slate-700">Signatures</h2>
            {approvals.length === 0 && acks.length === 0 ? (
              <p className="text-sm text-slate-400">None yet.</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {approvals.map((s) => (
                  <li key={s.id} className="flex justify-between"><span>✅ {s.signerName}</span><span className="text-xs text-slate-400">Approved</span></li>
                ))}
                {acks.map((s) => (
                  <li key={s.id} className="flex justify-between"><span>✍ {s.signerName}</span><span className="text-xs text-slate-400">{formatDateTime(s.signedAt)}</span></li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
