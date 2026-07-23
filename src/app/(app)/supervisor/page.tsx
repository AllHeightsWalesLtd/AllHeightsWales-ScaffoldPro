import Link from "next/link";
import { requireActor } from "@/server/auth/current";
import { myJobs } from "@/server/jobs/operations";
import { PageHeader, Card, EmptyState, Badge } from "@/components/ui";
import { formatDate, humanize } from "@/lib/format";

export default async function SupervisorPortalPage() {
  const actor = await requireActor();
  const { employee, jobs } = await myJobs(actor);

  return (
    <div>
      <PageHeader
        title="My jobs"
        subtitle={employee ? `${employee.firstName} ${employee.lastName} · ${employee.jobRole}` : "Supervisor & worker portal"}
      />

      {!employee ? (
        <EmptyState
          title="No worker record linked"
          hint="Your login isn't linked to an employee record yet. Ask an administrator to link it."
        />
      ) : jobs.length === 0 ? (
        <EmptyState title="No jobs assigned" hint="Jobs you supervise or are allocated to will appear here." />
      ) : (
        <div className="space-y-3">
          {jobs.map((j) => (
            <Card key={j.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <Link href={`/jobs/${j.id}`} className="font-semibold hover:text-brand-700">
                    {j.reference} · {j.customer.name}
                  </Link>
                  <p className="text-sm text-slate-500">{j.title}</p>
                  <p className="mt-1 text-xs text-slate-400">
                    {j.site?.name ?? "No site"} · {j.scheduledStart ? formatDate(j.scheduledStart) : "Unscheduled"} · {j._count.assignments} crew
                  </p>
                </div>
                <Badge tone="blue">{humanize(j.status)}</Badge>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
