import { requireActor } from "@/server/auth/current";
import { listCustomers } from "@/server/commercial/customers";
import { PageHeader } from "@/components/ui";
import { EstimatorForm } from "../EstimatorForm";

export default async function NewEstimatePage({
  searchParams,
}: {
  searchParams: Promise<{ customerId?: string; leadId?: string; siteId?: string }>;
}) {
  const actor = await requireActor();
  const sp = await searchParams;
  const customers = await listCustomers(actor);

  return (
    <div>
      <PageHeader
        title="New estimate"
        subtitle="Live pricing using your configured rates"
      />
      <EstimatorForm
        customers={customers.map((c) => ({ id: c.id, name: c.name }))}
        defaultCustomerId={sp.customerId}
        leadId={sp.leadId}
        siteId={sp.siteId}
      />
    </div>
  );
}
