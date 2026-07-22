import Link from "next/link";
import { requireActor } from "@/server/auth/current";
import { listJobs } from "@/server/jobs/jobs";
import { PageHeader, Card, EmptyState, Badge } from "@/components/ui";
import { formatMoney, formatDate, humanize } from "@/lib/format";

export default async function JobsPage() {
  const actor = await requireActor();
  const jobs = await listJobs(actor);

  return (
    <div>
      <PageHeader title="Jobs" subtitle="Created automatically when a quote is accepted" />
      {jobs.length === 0 ? (
        <EmptyState
          title="No jobs yet"
          hint="Jobs appear here the moment a customer accepts a quote."
        />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Ref</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Site</th>
                <th className="px-4 py-3">Value</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={j.id} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">
                    <Link href={`/jobs/${j.id}`} className="hover:text-brand-700">{j.reference}</Link>
                  </td>
                  <td className="px-4 py-3">{j.customer.name}</td>
                  <td className="px-4 py-3 text-slate-600">{j.site?.name ?? "—"}</td>
                  <td className="px-4 py-3 font-medium">{formatMoney(Number(j.contractValue))}</td>
                  <td className="px-4 py-3"><Badge tone="blue">{humanize(j.status)}</Badge></td>
                  <td className="px-4 py-3 text-slate-500">{formatDate(j.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
