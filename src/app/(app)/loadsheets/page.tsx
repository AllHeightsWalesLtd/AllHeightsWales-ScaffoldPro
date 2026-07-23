import Link from "next/link";
import { requireActor } from "@/server/auth/current";
import { listLoadSheets } from "@/server/inventory/loadsheets";
import { PageHeader, Card, EmptyState, Badge } from "@/components/ui";
import { formatDate, humanize } from "@/lib/format";

const TONE: Record<string, string> = {
  RETURNED: "green", ON_SITE: "blue", PARTIALLY_RETURNED: "amber", LOADED: "blue", DRAFT: "slate",
};

export default async function LoadSheetsPage() {
  const actor = await requireActor();
  const sheets = await listLoadSheets(actor);
  return (
    <div>
      <PageHeader title="Load sheets" subtitle="Created from a job's reserved materials" />
      {sheets.length === 0 ? (
        <EmptyState title="No load sheets yet" hint="Reserve materials on a job, then create a load sheet from the job page." />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Ref</th>
                <th className="px-4 py-3">Job</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Lines</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
              </tr>
            </thead>
            <tbody>
              {sheets.map((s) => (
                <tr key={s.id} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs text-slate-500"><Link href={`/loadsheets/${s.id}`} className="hover:text-brand-700">{s.reference}</Link></td>
                  <td className="px-4 py-3">{s.job.reference}</td>
                  <td className="px-4 py-3 text-slate-600">{s.job.customer.name}</td>
                  <td className="px-4 py-3">{s._count.lines}</td>
                  <td className="px-4 py-3"><Badge tone={TONE[s.status] ?? "slate"}>{humanize(s.status)}</Badge></td>
                  <td className="px-4 py-3 text-slate-500">{formatDate(s.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
