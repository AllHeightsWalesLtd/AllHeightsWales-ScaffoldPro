import { requireActor } from "@/server/auth/current";
import { hasPermission } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { listAuditEvents } from "@/server/audit/query";
import { PageHeader, Card, EmptyState, Badge } from "@/components/ui";
import { formatDateTime, humanize } from "@/lib/format";

export default async function AuditPage() {
  const actor = await requireActor();
  if (!hasPermission(actor, PERMISSIONS.COMPANY_VIEW_ALL)) {
    return (
      <div>
        <PageHeader title="Audit history" />
        <EmptyState title="Restricted" hint="Only owners, directors and managers can view the audit history." />
      </div>
    );
  }
  const events = await listAuditEvents(actor, 150);

  return (
    <div>
      <PageHeader title="Audit history" subtitle="Every important action, recorded and attributable" />
      {events.length === 0 ? (
        <EmptyState title="No audit events yet" hint="Actions across the platform are recorded here." />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">By</th>
                <th className="px-4 py-3">Area</th>
                <th className="px-4 py-3">When</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id} className="border-b border-slate-100">
                  <td className="px-4 py-2.5 font-medium">{humanize(e.action.replace(/\./g, " "))}</td>
                  <td className="px-4 py-2.5 text-slate-600">{e.actorName}</td>
                  <td className="px-4 py-2.5">{e.targetType ? <Badge>{humanize(e.targetType)}</Badge> : "—"}</td>
                  <td className="px-4 py-2.5 text-slate-500">{formatDateTime(e.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
