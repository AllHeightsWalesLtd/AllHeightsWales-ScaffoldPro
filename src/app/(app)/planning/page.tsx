import Link from "next/link";
import { requireActor } from "@/server/auth/current";
import { planningData, unscheduledJobs, type PlanningView } from "@/server/planning/planning";
import { PageHeader, Card, Badge, EmptyState } from "@/components/ui";
import { formatDate, humanize } from "@/lib/format";

const VIEWS: PlanningView[] = ["day", "week", "month"];

const PRIORITY_TONE: Record<string, string> = {
  URGENT: "red", HIGH: "amber", NORMAL: "slate", LOW: "slate",
};

export default async function PlanningPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const actor = await requireActor();
  const sp = await searchParams;
  const view = (VIEWS.includes(sp.view as PlanningView) ? sp.view : "week") as PlanningView;

  const [board, unscheduled] = await Promise.all([
    planningData(actor, view),
    unscheduledJobs(actor),
  ]);

  const totalWarnings = board.jobs.reduce((s, j) => s + j.warnings.length, 0);

  return (
    <div>
      <PageHeader
        title="Planning board"
        subtitle={`${formatDate(board.from)} – ${formatDate(board.to)}`}
        action={
          <div className="flex gap-1 rounded-lg border border-slate-200 bg-white p-1">
            {VIEWS.map((v) => (
              <Link
                key={v}
                href={`/planning?view=${v}`}
                className={`rounded-md px-3 py-1 text-sm font-medium capitalize ${v === view ? "bg-brand-600 text-white" : "text-slate-600 hover:bg-slate-50"}`}
              >
                {v}
              </Link>
            ))}
          </div>
        }
      />

      {totalWarnings > 0 ? (
        <div className="mb-4 rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-800">
          {totalWarnings} scheduling warning{totalWarnings === 1 ? "" : "s"} across {board.jobs.length} job(s).
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Scheduled</h2>
          {board.jobs.length === 0 ? (
            <EmptyState title="Nothing scheduled in this window" hint="Schedule a job from its page to see it here." />
          ) : (
            board.jobs.map((j) => (
              <Card key={j.id}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <Link href={`/jobs/${j.id}`} className="font-semibold hover:text-brand-700">
                      {j.reference} · {j.customerName}
                    </Link>
                    <p className="text-sm text-slate-500">{j.title}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      {j.scheduledStart ? formatDate(j.scheduledStart) : "—"} → {j.scheduledEnd ? formatDate(j.scheduledEnd) : "—"}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Badge tone={PRIORITY_TONE[j.priority] ?? "slate"}>{humanize(j.priority)}</Badge>
                    <Badge tone="blue">{humanize(j.status)}</Badge>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
                  <span className="text-slate-500">Supervisor: <span className="text-slate-700">{j.supervisorName ?? "—"}</span></span>
                  <span className="text-slate-500">Crew: <span className="text-slate-700">{j.crew.length ? j.crew.map((c) => c.name).join(", ") : "—"}</span></span>
                  <span className="text-slate-500">Vehicles: <span className="text-slate-700">{j.vehicles.length ? j.vehicles.map((v) => v.registration).join(", ") : "—"}</span></span>
                </div>
                {j.warnings.length > 0 ? (
                  <ul className="mt-3 space-y-1 rounded-lg bg-amber-50 p-2 text-xs text-amber-800">
                    {j.warnings.map((w, i) => (
                      <li key={i}>⚠ {w.message}</li>
                    ))}
                  </ul>
                ) : null}
              </Card>
            ))
          )}
        </div>

        <div>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
            Awaiting scheduling
          </h2>
          {unscheduled.length === 0 ? (
            <Card><p className="text-sm text-slate-400">Nothing waiting.</p></Card>
          ) : (
            <div className="space-y-2">
              {unscheduled.map((j) => (
                <Card key={j.id}>
                  <Link href={`/jobs/${j.id}`} className="font-medium hover:text-brand-700">
                    {j.reference}
                  </Link>
                  <p className="text-sm text-slate-500">{j.customer.name}</p>
                  <p className="text-xs text-slate-400">{j.title}</p>
                </Card>
              ))}
            </div>
          )}
          <p className="mt-3 text-xs text-slate-400">
            Drag-and-drop rescheduling is deferred until the scheduling and
            conflict rules are proven (per the product plan). Schedule from each
            job page for now.
          </p>
        </div>
      </div>
    </div>
  );
}
