import Link from "next/link";
import { requireActor } from "@/server/auth/current";
import { listScaffolds } from "@/server/safety/scaffold";
import { PageHeader, Card, EmptyState, Badge } from "@/components/ui";
import { formatDate, humanize } from "@/lib/format";

const STATUS_TONE: Record<string, string> = {
  ON_HIRE: "green", DEFECTS: "red", INSPECTION_OVERDUE: "amber", DISMANTLED: "slate", ERECTED: "blue",
};

export default async function ScaffoldsPage() {
  const actor = await requireActor();
  const scaffolds = await listScaffolds(actor);

  return (
    <div>
      <PageHeader title="Scaffold register" subtitle="Every erected scaffold as a permanent digital twin" />
      {scaffolds.length === 0 ? (
        <EmptyState title="No scaffolds yet" hint="Scaffolds are created automatically when a handover is completed." />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Ref</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Defects</th>
                <th className="px-4 py-3">Inspections</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Erected</th>
              </tr>
            </thead>
            <tbody>
              {scaffolds.map((s) => (
                <tr key={s.id} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">
                    <Link href={`/scaffolds/${s.id}`} className="hover:text-brand-700">{s.reference}</Link>
                  </td>
                  <td className="px-4 py-3">{s.job.customer.name}</td>
                  <td className="px-4 py-3 text-slate-600">{s.scaffoldType ?? "—"}</td>
                  <td className="px-4 py-3">{s._count.defects}</td>
                  <td className="px-4 py-3">{s._count.inspections}</td>
                  <td className="px-4 py-3"><Badge tone={STATUS_TONE[s.status] ?? "slate"}>{humanize(s.status)}</Badge></td>
                  <td className="px-4 py-3 text-slate-500">{formatDate(s.erectedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
