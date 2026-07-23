import Link from "next/link";
import { requireActor } from "@/server/auth/current";
import { forTenant } from "@/server/db/client";
import { hasPermission } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { PageHeader, Card, Badge, EmptyState } from "@/components/ui";
import { ROLE_LABELS } from "@/server/rbac/roles";

export default async function SettingsPage() {
  const actor = await requireActor();
  if (!hasPermission(actor, PERMISSIONS.TENANT_ADMIN)) {
    return (
      <div>
        <PageHeader title="Settings" />
        <EmptyState title="Restricted" hint="Only company administrators can manage settings." />
      </div>
    );
  }
  const tenant = await forTenant(actor.tenantId!).tenant.findUnique({ where: { id: actor.tenantId! } });

  return (
    <div className="max-w-3xl">
      <PageHeader title="Settings" subtitle="Company profile, pricing and your roles" />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Company profile</h2>
          <dl className="grid grid-cols-2 gap-y-2 text-sm">
            <dt className="text-slate-500">Name</dt><dd>{tenant?.name}</dd>
            <dt className="text-slate-500">Email</dt><dd>{tenant?.email ?? "—"}</dd>
            <dt className="text-slate-500">Phone</dt><dd>{tenant?.phone ?? "—"}</dd>
            <dt className="text-slate-500">Address</dt>
            <dd>{[tenant?.addressLine1, tenant?.city, tenant?.postcode].filter(Boolean).join(", ") || "—"}</dd>
            <dt className="text-slate-500">VAT</dt><dd>{tenant?.vatNumber ?? "—"}</dd>
            <dt className="text-slate-500">Company no.</dt><dd>{tenant?.companyNumber ?? "—"}</dd>
          </dl>
          <p className="mt-3 text-xs text-slate-400">Editing company branding is available via tenant onboarding (Phase 9).</p>
        </Card>

        <Card>
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Configuration</h2>
          <ul className="space-y-2 text-sm">
            <li><Link href="/settings/pricing" className="font-medium text-brand-700 hover:underline">Pricing &amp; estimator rates →</Link></li>
            <li><Link href="/audit" className="font-medium text-brand-700 hover:underline">Audit history →</Link></li>
          </ul>
          <h2 className="mb-2 mt-4 text-sm font-semibold text-slate-700">Your roles</h2>
          <div className="flex flex-wrap gap-2">
            {actor.roles.map((r) => <Badge key={r}>{ROLE_LABELS[r]}</Badge>)}
          </div>
        </Card>
      </div>
    </div>
  );
}
