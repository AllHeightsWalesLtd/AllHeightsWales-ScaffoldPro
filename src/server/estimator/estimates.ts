/**
 * Estimate service. Runs the pricing engine against a tenant's configuration
 * and persists the inputs + computed breakdown so a quote can be built from it.
 */

import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { forTenant } from "@/server/db/client";
import { authorize, type ActorContext } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { recordAudit } from "@/server/audit/log";
import { nextReference } from "@/server/commercial/references";
import { getPricingConfig } from "./config";
import {
  computeEstimate,
  estimateInputSchema,
  type EstimateBreakdown,
} from "./pricing";

export const createEstimateSchema = z.object({
  leadId: z.string().optional(),
  customerId: z.string().optional(),
  siteId: z.string().optional(),
  notesInternal: z.string().trim().optional(),
  notesCustomer: z.string().trim().optional(),
  input: estimateInputSchema,
});
export type CreateEstimateInput = z.infer<typeof createEstimateSchema>;

/** Preview pricing without saving (used by the live estimator UI). */
export async function previewEstimate(
  actor: ActorContext,
  input: unknown,
): Promise<EstimateBreakdown> {
  authorize(actor, PERMISSIONS.CRM_VIEW);
  const config = await getPricingConfig(actor.tenantId!);
  return computeEstimate(estimateInputSchema.parse(input), config);
}

export async function createEstimate(
  actor: ActorContext,
  raw: CreateEstimateInput,
) {
  authorize(actor, PERMISSIONS.CRM_MANAGE);
  const tenantId = actor.tenantId!;
  const parsed = createEstimateSchema.parse(raw);
  const config = await getPricingConfig(tenantId);
  const breakdown = computeEstimate(parsed.input, config);
  const reference = await nextReference(tenantId, "ESTIMATE");
  const db = forTenant(tenantId);

  const estimate = await db.estimate.create({
    data: {
      tenantId,
      reference,
      leadId: parsed.leadId || null,
      customerId: parsed.customerId || null,
      siteId: parsed.siteId || null,
      notesInternal: parsed.notesInternal || null,
      notesCustomer: parsed.notesCustomer || null,
      inputs: parsed.input as unknown as Prisma.InputJsonValue,
      breakdown: breakdown as unknown as Prisma.InputJsonValue,
      estimatedCost: breakdown.estimatedCost,
      sellingPrice: breakdown.net,
      grossProfit: breakdown.grossProfit,
      grossMargin: breakdown.grossMargin,
    },
  });

  await recordAudit({
    action: "estimate.created",
    tenantId,
    actorId: actor.userId,
    targetType: "ESTIMATE",
    targetId: estimate.id,
    metadata: { reference, net: breakdown.net },
  });
  return estimate;
}

export async function getEstimate(actor: ActorContext, id: string) {
  authorize(actor, PERMISSIONS.CRM_VIEW);
  const db = forTenant(actor.tenantId!);
  return db.estimate.findUnique({
    where: { id },
    include: {
      customer: true,
      site: true,
      lead: true,
      quotes: { orderBy: { createdAt: "desc" } },
    },
  });
}

export async function listEstimates(actor: ActorContext) {
  authorize(actor, PERMISSIONS.CRM_VIEW);
  const db = forTenant(actor.tenantId!);
  return db.estimate.findMany({
    orderBy: { createdAt: "desc" },
    include: { customer: { select: { name: true } } },
  });
}
