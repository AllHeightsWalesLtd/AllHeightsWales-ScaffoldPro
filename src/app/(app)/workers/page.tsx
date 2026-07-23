import Link from "next/link";
import { requireActor } from "@/server/auth/current";
import { listEmployees, expiringQualifications } from "@/server/workforce/employees";
import { hasPermission } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { PageHeader, Card, LinkButton, EmptyState, Badge } from "@/components/ui";
import { formatDate, humanize } from "@/lib/format";

export default async function WorkersPage() {
  const actor = await requireActor();
  const [employees, expiring] = await Promise.all([
    listEmployees(actor),
    expiringQualifications(actor, 60),
  ]);
  const canManage = hasPermission(actor, PERMISSIONS.WORKFORCE_MANAGE);

  return (
    <div>
      <PageHeader
        title="Workers"
        action={canManage ? <LinkButton href="/workers/new">Add worker</LinkButton> : undefined}
      />

      {expiring.length > 0 ? (
        <Card className="mb-4 border-amber-200 bg-amber-50">
          <h2 className="mb-2 text-sm font-semibold text-amber-800">Qualifications expiring soon</h2>
          <ul className="space-y-1 text-sm text-amber-800">
            {expiring.map((q) => (
              <li key={q.id}>
                {q.employee.firstName} {q.employee.lastName} — {q.name} ({humanize(q.type)}) expires {formatDate(q.expiresAt)}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {employees.length === 0 ? (
        <EmptyState
          title="No workers yet"
          hint="Add your team to allocate them to jobs."
          action={canManage ? <LinkButton href="/workers/new">Add worker</LinkButton> : undefined}
        />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Ref</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Quals</th>
              </tr>
            </thead>
            <tbody>
              {employees.map((e) => (
                <tr key={e.id} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">{e.reference}</td>
                  <td className="px-4 py-3">
                    <Link href={`/workers/${e.id}`} className="font-medium hover:text-brand-700">
                      {e.firstName} {e.lastName}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{e.jobRole}</td>
                  <td className="px-4 py-3"><Badge tone={e.employmentStatus === "ACTIVE" ? "green" : "slate"}>{humanize(e.employmentStatus)}</Badge></td>
                  <td className="px-4 py-3">{e.qualifications.length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
