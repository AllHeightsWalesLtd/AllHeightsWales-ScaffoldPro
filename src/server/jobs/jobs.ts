/**
 * Job service (Phase 2 scope). Jobs are created automatically when a quote is
 * accepted; Phase 3 expands them with scheduling, crews, and attendance.
 */

import type { Prisma } from "@prisma/client";
import { forTenant } from "@/server/db/client";
import { authorize, type ActorContext } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { nextReference } from "@/server/commercial/references";

/**
 * Create a Job from an accepted quote. MUST run inside a transaction (tx) so
 * job creation is atomic with the acceptance record. tenantId is passed
 * explicitly because the transaction client is not tenant-scoped.
 */
export async function createJobFromQuoteTx(
  tx: Prisma.TransactionClient,
  params: {
    tenantId: string;
    quoteId: string;
    customerId: string;
    siteId: string | null;
    estimateId: string | null;
    leadId: string | null;
    title: string;
    scope: string | null;
    contractValue: number;
    createdByUserId?: string | null;
  },
) {
  const reference = await nextReference(params.tenantId, "JOB", tx);
  const job = await tx.job.create({
    data: {
      tenantId: params.tenantId,
      reference,
      quoteId: params.quoteId,
      customerId: params.customerId,
      siteId: params.siteId,
      estimateId: params.estimateId,
      leadId: params.leadId,
      title: params.title,
      scope: params.scope,
      contractValue: params.contractValue,
      status: "AWAITING_SCHEDULING",
      createdByUserId: params.createdByUserId ?? null,
    },
  });
  await tx.jobTimelineEvent.create({
    data: {
      tenantId: params.tenantId,
      jobId: job.id,
      type: "created",
      message: `Job created from accepted quote. Awaiting scheduling.`,
    },
  });
  return job;
}

export async function listJobs(actor: ActorContext) {
  authorize(actor, PERMISSIONS.JOB_VIEW);
  const db = forTenant(actor.tenantId!);
  return db.job.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      customer: { select: { name: true } },
      site: { select: { name: true } },
    },
  });
}

export async function getJob(actor: ActorContext, id: string) {
  authorize(actor, PERMISSIONS.JOB_VIEW);
  const db = forTenant(actor.tenantId!);
  return db.job.findUnique({
    where: { id },
    include: { customer: true, site: true, quote: true },
  });
}
