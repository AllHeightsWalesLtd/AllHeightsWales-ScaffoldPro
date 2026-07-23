import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActor } from "@/server/auth/current";
import { getEmployee } from "@/server/workforce/employees";
import { hasPermission } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { PageHeader, Card, Badge, SubmitButton } from "@/components/ui";
import { formatDate, humanize } from "@/lib/format";
import { addQualificationAction, recordAbsenceAction } from "../actions";

function expiryTone(expiresAt: Date | null): string {
  if (!expiresAt) return "slate";
  const days = (expiresAt.getTime() - Date.now()) / 86400_000;
  if (days < 0) return "red";
  if (days < 60) return "amber";
  return "green";
}

export default async function WorkerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const actor = await requireActor();
  const emp = await getEmployee(actor, id);
  if (!emp) notFound();
  const canManage = hasPermission(actor, PERMISSIONS.WORKFORCE_MANAGE);

  return (
    <div className="max-w-4xl">
      <PageHeader
        title={`${emp.firstName} ${emp.lastName}`}
        subtitle={`${emp.reference} · ${emp.jobRole}`}
        action={<Badge tone={emp.employmentStatus === "ACTIVE" ? "green" : "slate"}>{humanize(emp.employmentStatus)}</Badge>}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Details</h2>
          <dl className="grid grid-cols-2 gap-y-2 text-sm">
            <dt className="text-slate-500">Email</dt><dd>{emp.email ?? "—"}</dd>
            <dt className="text-slate-500">Phone</dt><dd>{emp.phone ?? "—"}</dd>
            <dt className="text-slate-500">Emergency</dt>
            <dd>{emp.emergencyContactName ? `${emp.emergencyContactName} · ${emp.emergencyContactPhone ?? ""}` : "—"}</dd>
            <dt className="text-slate-500">Hourly rate</dt>
            <dd>{emp.hourlyRate ? `£${Number(emp.hourlyRate).toFixed(2)}` : "—"}</dd>
          </dl>
        </Card>

        <Card>
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Recent job assignments</h2>
          {emp.assignments.length === 0 ? (
            <p className="text-sm text-slate-400">None.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {emp.assignments.map((a) => (
                <li key={a.id}>
                  <Link href={`/jobs/${a.jobId}`} className="text-brand-700 hover:underline">{a.job.reference}</Link>
                  {" "}— {formatDate(a.startDate)}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">Qualifications & training</h2>
        {emp.qualifications.length === 0 ? (
          <p className="mb-3 text-sm text-slate-400">No qualifications recorded.</p>
        ) : (
          <ul className="mb-3 space-y-1 text-sm">
            {emp.qualifications.map((q) => (
              <li key={q.id} className="flex items-center gap-2">
                <Badge tone="slate">{humanize(q.type)}</Badge>
                <span className="font-medium">{q.name}</span>
                {q.expiresAt ? <Badge tone={expiryTone(q.expiresAt)}>Expires {formatDate(q.expiresAt)}</Badge> : null}
              </li>
            ))}
          </ul>
        )}
        {canManage ? (
          <form action={addQualificationAction} className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
            <input type="hidden" name="employeeId" value={emp.id} />
            <select name="type" className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm">
              {["CISRS", "CSCS", "TRAINING", "MEDICAL", "OTHER"].map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <input name="name" placeholder="Name (e.g. CISRS Advanced)" required className="flex-1 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
            <input name="expiresAt" type="date" className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
            <SubmitButton variant="secondary">Add</SubmitButton>
          </form>
        ) : null}
      </Card>

      <Card className="mt-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">Holiday & absence</h2>
        {emp.absences.length === 0 ? (
          <p className="mb-3 text-sm text-slate-400">None recorded.</p>
        ) : (
          <ul className="mb-3 space-y-1 text-sm">
            {emp.absences.map((a) => (
              <li key={a.id}>
                <Badge tone="slate">{humanize(a.type)}</Badge> {formatDate(a.startDate)} → {formatDate(a.endDate)}
              </li>
            ))}
          </ul>
        )}
        {canManage ? (
          <form action={recordAbsenceAction} className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
            <input type="hidden" name="employeeId" value={emp.id} />
            <select name="type" className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm">
              {["HOLIDAY", "SICK", "UNPAID", "OTHER"].map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <input name="startDate" type="date" required className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
            <input name="endDate" type="date" required className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
            <SubmitButton variant="secondary">Record</SubmitButton>
          </form>
        ) : null}
      </Card>
    </div>
  );
}
