import { notFound, redirect } from "next/navigation";
import { requireActor } from "@/server/auth/current";
import { getJob } from "@/server/jobs/jobs";
import { forTenant } from "@/server/db/client";
import { hasPermission } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { PageHeader } from "@/components/ui";
import { HandoverForm } from "./HandoverForm";

export default async function HandoverPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const actor = await requireActor();
  if (!hasPermission(actor, PERMISSIONS.SAFETY_MANAGE)) redirect(`/jobs/${id}`);

  const job = await getJob(actor, id);
  if (!job) notFound();

  // If a scaffold already exists, go straight to it.
  const existing = await forTenant(actor.tenantId!).scaffold.findFirst({ where: { jobId: id }, select: { id: true } });
  if (existing) redirect(`/scaffolds/${existing.id}`);

  return (
    <div className="max-w-2xl">
      <PageHeader
        title={`Handover — ${job.reference}`}
        subtitle="Complete the handover to create the scaffold digital twin"
      />
      <HandoverForm
        jobId={job.id}
        defaultCustomer={job.customer.name}
        defaultAddress={job.site?.name ?? undefined}
      />
    </div>
  );
}
