import Link from "next/link";
import { requireActor } from "@/server/auth/current";
import { complianceDashboard } from "@/server/safety/compliance";
import { inspectionQueues } from "@/server/safety/inspections";
import { outstandingDefects } from "@/server/safety/defects";
import { PageHeader, Card, Badge } from "@/components/ui";
import { formatDate, humanize } from "@/lib/format";

export default async function CompliancePage() {
  const actor = await requireActor();
  const [dash, queues, defects] = await Promise.all([
    complianceDashboard(actor),
    inspectionQueues(actor),
    outstandingDefects(actor),
  ]);

  const stats: { label: string; value: number; tone: string }[] = [
    { label: "Inspections due (3d)", value: dash.inspectionsDue, tone: dash.inspectionsDue ? "amber" : "green" },
    { label: "Overdue inspections", value: dash.inspectionsOverdue, tone: dash.inspectionsOverdue ? "red" : "green" },
    { label: "Outstanding defects", value: dash.outstandingDefects, tone: dash.outstandingDefects ? "amber" : "green" },
    { label: "Critical defects", value: dash.criticalDefects, tone: dash.criticalDefects ? "red" : "green" },
    { label: "RAMS outstanding", value: dash.ramsOutstanding, tone: dash.ramsOutstanding ? "amber" : "green" },
    { label: "Toolbox talks outstanding", value: dash.toolboxTalksOutstanding, tone: dash.toolboxTalksOutstanding ? "amber" : "green" },
    { label: "Workers unsigned", value: dash.workersUnsigned, tone: dash.workersUnsigned ? "amber" : "green" },
    { label: "Qualifications expiring", value: dash.expiringQualifications, tone: dash.expiringQualifications ? "amber" : "green" },
  ];

  return (
    <div>
      <PageHeader title="Compliance dashboard" subtitle="Live safety status across the company" />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label}>
            <p className="text-sm text-slate-500">{s.label}</p>
            <p className={`mt-1 text-2xl font-bold ${s.tone === "red" ? "text-red-600" : s.tone === "amber" ? "text-amber-600" : "text-emerald-600"}`}>
              {s.value}
            </p>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card>
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Scaffold status</h2>
          {dash.scaffoldStatus.length === 0 ? (
            <p className="text-sm text-slate-400">No scaffolds yet.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {dash.scaffoldStatus.map((s) => (
                <li key={s.status} className="flex justify-between">
                  <span>{humanize(s.status)}</span>
                  <span className="font-medium">{s.count}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-slate-400">Weather alerts: not configured (live weather arrives with Phase 9 integrations).</p>
        </Card>

        <Card>
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Inspections due & overdue</h2>
          {queues.overdue.length === 0 && queues.dueSoon.length === 0 ? (
            <p className="text-sm text-slate-400">Nothing due.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {queues.overdue.map((i) => (
                <li key={i.id} className="flex justify-between">
                  <Link href={`/inspections/${i.id}`} className="text-brand-700 hover:underline">{i.scaffold.reference}</Link>
                  <Badge tone="red">Overdue {formatDate(i.scheduledFor)}</Badge>
                </li>
              ))}
              {queues.dueSoon.map((i) => (
                <li key={i.id} className="flex justify-between">
                  <Link href={`/inspections/${i.id}`} className="text-brand-700 hover:underline">{i.scaffold.reference}</Link>
                  <Badge tone="amber">Due {formatDate(i.scheduledFor)}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Outstanding defects</h2>
          {defects.length === 0 ? (
            <p className="text-sm text-slate-400">None outstanding.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {defects.map((d) => (
                <li key={d.id} className="flex justify-between">
                  <span>{d.scaffold.reference}: {d.description.slice(0, 30)}</span>
                  <Badge tone={d.severity === "CRITICAL" ? "red" : d.severity === "MAJOR" ? "amber" : "slate"}>{humanize(d.severity)}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
