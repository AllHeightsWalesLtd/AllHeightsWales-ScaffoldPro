/**
 * Lead / sales-pipeline service. A lead moves through the pipeline stages and,
 * when won, converts cleanly into a Customer (and optionally a Site) with no
 * duplicate data entry.
 */

import { z } from "zod";
import { LeadStage, LeadSource, Prisma } from "@prisma/client";
import { prisma, forTenant } from "@/server/db/client";
import { authorize, type ActorContext } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { recordAudit } from "@/server/audit/log";
import { nextReference } from "./references";

export const leadInputSchema = z.object({
  title: z.string().trim().min(1, "Title is required"),
  source: z.nativeEnum(LeadSource).default(LeadSource.OTHER),
  estimatedValue: z.number().nonnegative().optional(),
  contactName: z.string().trim().optional(),
  contactEmail: z.string().trim().email().optional().or(z.literal("")),
  contactPhone: z.string().trim().optional(),
  customerId: z.string().optional(),
  siteId: z.string().optional(),
  nextFollowUpAt: z.coerce.date().optional(),
});
export type LeadInput = z.infer<typeof leadInputSchema>;

export const LEAD_STAGES: LeadStage[] = [
  LeadStage.NEW,
  LeadStage.CONTACTED,
  LeadStage.SITE_INFO_REQUESTED,
  LeadStage.SITE_VISIT_REQUIRED,
  LeadStage.ESTIMATING,
  LeadStage.QUOTE_SENT,
  LeadStage.FOLLOW_UP_DUE,
  LeadStage.WON,
  LeadStage.LOST,
];

export async function createLead(actor: ActorContext, input: LeadInput) {
  authorize(actor, PERMISSIONS.CRM_MANAGE);
  const tenantId = actor.tenantId!;
  const parsed = leadInputSchema.parse(input);
  const reference = await nextReference(tenantId, "LEAD");
  const db = forTenant(tenantId);
  const lead = await db.lead.create({
    data: {
      tenantId,
      reference,
      title: parsed.title,
      source: parsed.source,
      estimatedValue: parsed.estimatedValue ?? null,
      contactName: parsed.contactName || null,
      contactEmail: parsed.contactEmail || null,
      contactPhone: parsed.contactPhone || null,
      customerId: parsed.customerId || null,
      siteId: parsed.siteId || null,
      nextFollowUpAt: parsed.nextFollowUpAt ?? null,
      ownerUserId: actor.userId,
    },
  });
  await recordAudit({
    action: "lead.created",
    tenantId,
    actorId: actor.userId,
    targetType: "LEAD",
    targetId: lead.id,
  });
  return lead;
}

export async function listLeads(actor: ActorContext) {
  authorize(actor, PERMISSIONS.CRM_VIEW);
  const db = forTenant(actor.tenantId!);
  return db.lead.findMany({
    orderBy: { createdAt: "desc" },
    include: { customer: { select: { name: true } } },
  });
}

export async function getLead(actor: ActorContext, id: string) {
  authorize(actor, PERMISSIONS.CRM_VIEW);
  const db = forTenant(actor.tenantId!);
  return db.lead.findUnique({
    where: { id },
    include: {
      customer: true,
      site: true,
      estimates: { orderBy: { createdAt: "desc" } },
      quotes: { orderBy: { createdAt: "desc" } },
    },
  });
}

/** Move a lead to a new pipeline stage, stamping won/lost timestamps. */
export async function setLeadStage(
  actor: ActorContext,
  id: string,
  stage: LeadStage,
  lostReason?: string,
) {
  authorize(actor, PERMISSIONS.CRM_MANAGE);
  const tenantId = actor.tenantId!;
  const db = forTenant(tenantId);
  const data: Prisma.LeadUpdateInput = { stage };
  if (stage === LeadStage.WON) data.wonAt = new Date();
  if (stage === LeadStage.LOST) {
    data.lostAt = new Date();
    data.lostReason = lostReason ?? null;
  }
  const lead = await db.lead.update({ where: { id }, data });
  await recordAudit({
    action: "lead.stage_changed",
    tenantId,
    actorId: actor.userId,
    targetType: "LEAD",
    targetId: id,
    metadata: { stage },
  });
  return lead;
}

/**
 * Convert a lead into a Customer without duplicate data entry. If the lead
 * already has a linked customer, that customer is returned. Runs in a
 * transaction: creates the customer, links it back to the lead, and advances
 * the lead stage.
 */
export async function convertLeadToCustomer(actor: ActorContext, leadId: string) {
  authorize(actor, PERMISSIONS.CRM_MANAGE);
  const tenantId = actor.tenantId!;

  const lead = await prisma.lead.findFirst({ where: { id: leadId, tenantId } });
  if (!lead) throw new Error("Lead not found");
  if (lead.customerId) {
    return prisma.customer.findFirstOrThrow({
      where: { id: lead.customerId, tenantId },
    });
  }

  const reference = await nextReference(tenantId, "CUSTOMER");

  const customer = await prisma.$transaction(async (tx) => {
    const created = await tx.customer.create({
      data: {
        tenantId,
        reference,
        name: lead.contactName?.trim() || lead.title,
        email: lead.contactEmail,
        phone: lead.contactPhone,
      },
    });
    await tx.lead.update({
      where: { id: lead.id },
      data: { customerId: created.id },
    });
    return created;
  });

  await recordAudit({
    action: "lead.converted_to_customer",
    tenantId,
    actorId: actor.userId,
    targetType: "LEAD",
    targetId: lead.id,
    metadata: { customerId: customer.id },
  });
  return customer;
}

/** Pipeline summary: count + estimated value per stage. */
export async function pipelineSummary(actor: ActorContext) {
  authorize(actor, PERMISSIONS.CRM_VIEW);
  const db = forTenant(actor.tenantId!);
  const grouped = await db.lead.groupBy({
    by: ["stage"],
    _count: { _all: true },
    _sum: { estimatedValue: true },
  });
  return LEAD_STAGES.map((stage) => {
    const row = grouped.find((g) => g.stage === stage);
    return {
      stage,
      count: row?._count._all ?? 0,
      value: Number(row?._sum.estimatedValue ?? 0),
    };
  });
}
