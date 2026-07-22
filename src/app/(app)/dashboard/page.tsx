import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentActor } from "@/server/auth/current";
import { forTenant } from "@/server/db/client";
import { hasPermission } from "@/server/rbac/authorize";
import { ROLE_LABELS, PERMISSIONS } from "@/server/rbac/roles";
import { Card, PageHeader, Badge } from "@/components/ui";
import { formatMoney } from "@/lib/format";
import { QUICK_ACTIONS } from "./quick-actions";

export default async function DashboardPage() {
  const actor = await getCurrentActor();
  if (!actor) redirect("/login");

  const canSeeFinance = hasPermission(actor, PERMISSIONS.FINANCE_VIEW);
  const canViewCrm = hasPermission(actor, PERMISSIONS.CRM_VIEW);
  const availableActions = QUICK_ACTIONS.filter((a) =>
    hasPermission(actor, a.permission),
  );

  // Live, tenant-scoped figures.
  let stats = {
    teamSize: 0,
    openQuotes: 0,
    activeJobs: 0,
    pipelineValue: 0,
    acceptedValue: 0,
    openTasks: 0,
  };

  if (actor.tenantId) {
    const db = forTenant(actor.tenantId);
    const [teamSize, openQuotes, activeJobs, pipeline, accepted, openTasks] =
      await Promise.all([
        db.membership.count({ where: { status: "ACTIVE" } }),
        db.quote.count({ where: { status: { in: ["SENT", "VIEWED", "FOLLOW_UP_DUE"] } } }),
        db.job.count({ where: { status: { notIn: ["CLOSED", "CANCELLED"] } } }),
        db.lead.aggregate({
          _sum: { estimatedValue: true },
          where: { stage: { notIn: ["WON", "LOST"] } },
        }),
        db.job.aggregate({ _sum: { contractValue: true } }),
        db.task.count({ where: { status: "OPEN" } }),
      ]);
    stats = {
      teamSize,
      openQuotes,
      activeJobs,
      pipelineValue: Number(pipeline._sum.estimatedValue ?? 0),
      acceptedValue: Number(accepted._sum.contractValue ?? 0),
      openTasks,
    };
  }

  return (
    <div>
      <PageHeader
        title={`Welcome, ${actor.fullName.split(" ")[0]}`}
        subtitle={actor.tenantName ?? "Platform administration"}
      />

      <Card className="mb-6">
        <p className="text-sm text-slate-500">Signed in as</p>
        <p className="text-lg font-semibold">{actor.fullName}</p>
        <p className="text-sm text-slate-500">{actor.email}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {actor.isPlatformAdmin ? <Badge tone="blue">Platform Super Admin</Badge> : null}
          {actor.roles.map((r) => (
            <Badge key={r}>{ROLE_LABELS[r]}</Badge>
          ))}
        </div>
      </Card>

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Active jobs" value={stats.activeJobs} />
        <Stat label="Open quotes" value={stats.openQuotes} />
        {canViewCrm ? (
          <Stat label="Pipeline value" value={formatMoney(stats.pipelineValue)} />
        ) : (
          <Stat label="Team members" value={stats.teamSize} />
        )}
        {canSeeFinance ? (
          <Stat label="Accepted (contract) value" value={formatMoney(stats.acceptedValue)} />
        ) : (
          <Stat label="Open tasks" value={stats.openTasks} />
        )}
      </div>

      <section className="mb-6">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
          Quick actions
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {availableActions.map((a) =>
            a.href ? (
              <Link
                key={a.key}
                href={a.href}
                className="rounded-xl border border-slate-200 bg-white p-4 text-sm shadow-sm transition hover:border-brand-300 hover:shadow"
              >
                <p className="font-medium text-slate-800">{a.label}</p>
                <p className="mt-1 text-xs text-brand-600">Open →</p>
              </Link>
            ) : (
              <div
                key={a.key}
                className="rounded-xl border border-slate-200 bg-white p-4 text-sm shadow-sm"
              >
                <p className="font-medium text-slate-800">{a.label}</p>
                <p className="mt-1 text-xs text-slate-400">Phase {a.phase}</p>
              </div>
            ),
          )}
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <Card>
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold tracking-tight">{value}</p>
    </Card>
  );
}
