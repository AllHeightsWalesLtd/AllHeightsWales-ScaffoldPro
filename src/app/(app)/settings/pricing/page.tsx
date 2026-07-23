import { requireActor } from "@/server/auth/current";
import { getPricingConfig } from "@/server/estimator/config";
import { hasPermission } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { PageHeader, Card, EmptyState } from "@/components/ui";
import { PricingForm } from "./PricingForm";

export default async function PricingSettingsPage() {
  const actor = await requireActor();
  if (!hasPermission(actor, PERMISSIONS.TENANT_ADMIN)) {
    return (
      <div>
        <PageHeader title="Pricing" />
        <EmptyState title="Restricted" hint="Only company administrators can edit pricing." />
      </div>
    );
  }

  const config = await getPricingConfig(actor.tenantId!);

  return (
    <div className="max-w-2xl">
      <PageHeader
        title="Pricing configuration"
        subtitle="These rates drive every estimate for your company"
      />
      <Card>
        <PricingForm config={config} />
      </Card>
    </div>
  );
}
