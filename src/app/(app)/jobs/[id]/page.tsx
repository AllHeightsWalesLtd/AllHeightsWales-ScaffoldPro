import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActor } from "@/server/auth/current";
import { getJob } from "@/server/jobs/jobs";
import { PageHeader, Card, Badge } from "@/components/ui";
import { formatMoney, formatDate, humanize } from "@/lib/format";

export default async function JobDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const actor = await requireActor();
  const job = await getJob(actor, id);
  if (!job) notFound();

  return (
    <div className="max-w-3xl">
      <PageHeader
        title={`Job ${job.reference}`}
        subtitle={job.customer.name}
        action={<Badge tone="blue">{humanize(job.status)}</Badge>}
      />

      <Card className="mb-4">
        <h2 className="mb-2 text-sm font-semibold text-slate-700">Scope</h2>
        <p className="whitespace-pre-wrap text-sm text-slate-700">{job.scope ?? job.title}</p>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Details</h2>
          <dl className="grid grid-cols-2 gap-y-2 text-sm">
            <dt className="text-slate-500">Customer</dt>
            <dd>
              <Link href={`/customers/${job.customerId}`} className="text-brand-700 hover:underline">
                {job.customer.name}
              </Link>
            </dd>
            <dt className="text-slate-500">Site</dt><dd>{job.site?.name ?? "—"}</dd>
            <dt className="text-slate-500">Contract value</dt><dd className="font-medium">{formatMoney(Number(job.contractValue))}</dd>
            <dt className="text-slate-500">Created</dt><dd>{formatDate(job.createdAt)}</dd>
            <dt className="text-slate-500">Source quote</dt>
            <dd>
              {job.quote ? (
                <Link href={`/quotes/${job.quote.id}`} className="text-brand-700 hover:underline">
                  {job.quote.reference}
                </Link>
              ) : "—"}
            </dd>
          </dl>
        </Card>

        <Card>
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Next steps</h2>
          <p className="text-sm text-slate-500">
            Scheduling, crew and vehicle allocation, RAMS and inspections are
            delivered in Phase 3 and beyond. This job is ready to schedule.
          </p>
        </Card>
      </div>
    </div>
  );
}
