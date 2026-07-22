import Link from "next/link";
import { requireActor } from "@/server/auth/current";
import { listLeads, pipelineSummary } from "@/server/commercial/leads";
import { hasPermission } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { PageHeader, Card, LinkButton, EmptyState, Badge } from "@/components/ui";
import { formatMoney, formatDate, humanize } from "@/lib/format";

const STAGE_TONE: Record<string, string> = {
  WON: "green",
  LOST: "red",
  QUOTE_SENT: "purple",
  ESTIMATING: "amber",
};

export default async function LeadsPage() {
  const actor = await requireActor();
  const [leads, pipeline] = await Promise.all([
    listLeads(actor),
    pipelineSummary(actor),
  ]);
  const canManage = hasPermission(actor, PERMISSIONS.CRM_MANAGE);
  const totalPipeline = pipeline
    .filter((p) => p.stage !== "WON" && p.stage !== "LOST")
    .reduce((s, p) => s + p.value, 0);

  return (
    <div>
      <PageHeader
        title="Leads"
        subtitle="Sales pipeline"
        action={canManage ? <LinkButton href="/leads/new">New lead</LinkButton> : undefined}
      />

      <Card className="mb-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-700">Pipeline</h2>
          <span className="text-sm text-slate-500">
            Open value: <strong>{formatMoney(totalPipeline)}</strong>
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9">
          {pipeline.map((p) => (
            <div key={p.stage} className="rounded-lg bg-slate-50 p-2 text-center">
              <p className="text-lg font-bold">{p.count}</p>
              <p className="text-[10px] uppercase tracking-wide text-slate-500">
                {humanize(p.stage)}
              </p>
            </div>
          ))}
        </div>
      </Card>

      {leads.length === 0 ? (
        <EmptyState
          title="No leads yet"
          hint="Capture your first enquiry to start the pipeline."
          action={canManage ? <LinkButton href="/leads/new">New lead</LinkButton> : undefined}
        />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Ref</th>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Stage</th>
                <th className="px-4 py-3">Value</th>
                <th className="px-4 py-3">Created</th>
              </tr>
            </thead>
            <tbody>
              {leads.map((l) => (
                <tr key={l.id} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">
                    <Link href={`/leads/${l.id}`} className="hover:text-brand-700">
                      {l.reference}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <Link href={`/leads/${l.id}`} className="font-medium hover:text-brand-700">
                      {l.title}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{l.customer?.name ?? "—"}</td>
                  <td className="px-4 py-3">
                    <Badge tone={STAGE_TONE[l.stage] ?? "slate"}>{humanize(l.stage)}</Badge>
                  </td>
                  <td className="px-4 py-3">{l.estimatedValue ? formatMoney(Number(l.estimatedValue)) : "—"}</td>
                  <td className="px-4 py-3 text-slate-500">{formatDate(l.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
