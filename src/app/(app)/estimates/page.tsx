import Link from "next/link";
import { requireActor } from "@/server/auth/current";
import { listEstimates } from "@/server/estimator/estimates";
import { hasPermission } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { PageHeader, Card, LinkButton, EmptyState, Badge } from "@/components/ui";
import { formatMoney, formatPercent, formatDate, humanize } from "@/lib/format";

export default async function EstimatesPage() {
  const actor = await requireActor();
  const estimates = await listEstimates(actor);
  const canManage = hasPermission(actor, PERMISSIONS.CRM_MANAGE);

  return (
    <div>
      <PageHeader
        title="Estimates"
        action={canManage ? <LinkButton href="/estimates/new">New estimate</LinkButton> : undefined}
      />
      {estimates.length === 0 ? (
        <EmptyState
          title="No estimates yet"
          hint="Build your first estimate with the pricing engine."
          action={canManage ? <LinkButton href="/estimates/new">New estimate</LinkButton> : undefined}
        />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Ref</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Selling price</th>
                <th className="px-4 py-3">Margin</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
              </tr>
            </thead>
            <tbody>
              {estimates.map((e) => (
                <tr key={e.id} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">
                    <Link href={`/estimates/${e.id}`} className="hover:text-brand-700">{e.reference}</Link>
                  </td>
                  <td className="px-4 py-3">{e.customer?.name ?? "—"}</td>
                  <td className="px-4 py-3 font-medium">{formatMoney(Number(e.sellingPrice))}</td>
                  <td className="px-4 py-3">{formatPercent(Number(e.grossMargin))}</td>
                  <td className="px-4 py-3"><Badge>{humanize(e.status)}</Badge></td>
                  <td className="px-4 py-3 text-slate-500">{formatDate(e.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
