import { redirect } from "next/navigation";
import { getCurrentActor } from "@/server/auth/current";
import { forTenant } from "@/server/db/client";
import { hasPermission } from "@/server/rbac/authorize";
import { ROLE_LABELS, PERMISSIONS } from "@/server/rbac/roles";
import { logoutAction } from "./actions";
import { QUICK_ACTIONS } from "./quick-actions";

export default async function DashboardPage() {
  const actor = await getCurrentActor();
  if (!actor) redirect("/login");

  // Live, tenant-scoped figure: how many active team members are in this
  // company. Uses the isolating client so it can only ever count this tenant.
  let teamSize: number | null = null;
  if (actor.tenantId) {
    const db = forTenant(actor.tenantId);
    teamSize = await db.membership.count({ where: { status: "ACTIVE" } });
  }

  const roleLabels = actor.roles.map((r) => ROLE_LABELS[r]);
  const canSeeFinance = hasPermission(actor, PERMISSIONS.FINANCE_VIEW);
  const availableActions = QUICK_ACTIONS.filter((a) =>
    hasPermission(actor, a.permission),
  );

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <header className="mb-8 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">ScaffoldOS</h1>
          <p className="text-sm text-slate-500">
            {actor.tenantName ?? "Platform administration"}
          </p>
        </div>
        <form action={logoutAction}>
          <button
            type="submit"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Sign out
          </button>
        </form>
      </header>

      <section className="mb-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-sm text-slate-500">Signed in as</p>
        <p className="text-lg font-semibold">{actor.fullName}</p>
        <p className="text-sm text-slate-500">{actor.email}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {actor.isPlatformAdmin ? (
            <span className="rounded-full bg-brand-100 px-2.5 py-0.5 text-xs font-medium text-brand-700">
              Platform Super Admin
            </span>
          ) : null}
          {roleLabels.map((label) => (
            <span
              key={label}
              className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700"
            >
              {label}
            </span>
          ))}
        </div>
      </section>

      <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Active team members" value={teamSize ?? "—"} />
        <StatCard
          label="Finance visibility"
          value={canSeeFinance ? "Enabled" : "Restricted"}
        />
        <StatCard label="Your permissions" value={availableActions.length} />
      </section>

      <section className="mb-6">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
          Quick actions
        </h2>
        {availableActions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
            No quick actions are available for your role yet.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {availableActions.map((a) => (
              <div
                key={a.key}
                className="rounded-xl border border-slate-200 bg-white p-4 text-sm shadow-sm"
              >
                <p className="font-medium text-slate-800">{a.label}</p>
                <p className="mt-1 text-xs text-slate-400">
                  Available in Phase {a.phase}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-dashed border-slate-300 bg-white p-6">
        <h2 className="text-sm font-semibold text-slate-700">
          Foundation ready
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Authentication, multi-tenant isolation, role-based access control and
          audit logging are live. Feature modules (CRM, estimating, jobs,
          safety, inspections, invoicing) are delivered in the phases ahead.
        </p>
      </section>
    </main>
  );
}

function StatCard({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold tracking-tight">{value}</p>
    </div>
  );
}
