import Link from "next/link";
import { requireActor } from "@/server/auth/current";
import { listCustomers } from "@/server/commercial/customers";
import { hasPermission } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { PageHeader, Card, LinkButton, EmptyState } from "@/components/ui";
import { formatDate } from "@/lib/format";

export default async function CustomersPage() {
  const actor = await requireActor();
  const customers = await listCustomers(actor);
  const canManage = hasPermission(actor, PERMISSIONS.CRM_MANAGE);

  return (
    <div>
      <PageHeader
        title="Customers"
        action={canManage ? <LinkButton href="/customers/new">New customer</LinkButton> : undefined}
      />
      {customers.length === 0 ? (
        <EmptyState
          title="No customers yet"
          hint="Win a lead or add a customer directly."
          action={canManage ? <LinkButton href="/customers/new">New customer</LinkButton> : undefined}
        />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Ref</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Sites</th>
                <th className="px-4 py-3">Jobs</th>
                <th className="px-4 py-3">Since</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.id} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">{c.reference}</td>
                  <td className="px-4 py-3">
                    <Link href={`/customers/${c.id}`} className="font-medium hover:text-brand-700">
                      {c.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{c.email ?? c.phone ?? "—"}</td>
                  <td className="px-4 py-3">{c._count.sites}</td>
                  <td className="px-4 py-3">{c._count.jobs}</td>
                  <td className="px-4 py-3 text-slate-500">{formatDate(c.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
