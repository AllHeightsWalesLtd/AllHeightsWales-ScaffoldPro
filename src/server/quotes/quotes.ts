/**
 * Quote service — the spine of the commercial workflow:
 *
 *   Estimate → Quote (draft) → Sent → Viewed → Digital Acceptance → Job
 *
 * Quotes carry version history (immutable snapshots) and a public token so a
 * customer can view and accept without a login. Acceptance is transactional and
 * automatically creates the Job, records the signature, advances linked
 * records, and raises follow-up tasks.
 */

import { randomBytes } from "node:crypto";
import { z } from "zod";
import {
  LeadStage,
  QuoteStatus,
  EstimateStatus,
  TaskStatus,
  type Prisma,
} from "@prisma/client";
import { prisma, forTenant } from "@/server/db/client";
import { authorize, type ActorContext } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { recordAudit } from "@/server/audit/log";
import { nextReference } from "@/server/commercial/references";
import { createJobFromQuoteTx } from "@/server/jobs/jobs";
import type { EstimateBreakdown, LineItem } from "@/server/estimator/pricing";

// ---------------------------------------------------------------------------
// Snapshot (the immutable content of a quote version)
// ---------------------------------------------------------------------------

export interface QuoteSnapshot {
  scope: string;
  lineItems: LineItem[];
  exclusions: string[];
  paymentTerms: string;
  hireWeeksIncluded: number;
  hireWeeksTotal: number;
  additionalHireTerms: string;
  notesCustomer: string | null;
  confidence: EstimateBreakdown["confidence"];
  totals: {
    subtotal: number;
    additionalHire: number;
    discount: number;
    net: number;
    vat: number;
    total: number;
  };
}

const DEFAULT_EXCLUSIONS = [
  "Any works not detailed in the scope above.",
  "Out-of-hours or weekend working unless stated.",
  "Removal of obstructions preventing safe erection.",
];

export const createQuoteSchema = z.object({
  estimateId: z.string().min(1),
  customerId: z.string().min(1),
  siteId: z.string().optional(),
  leadId: z.string().optional(),
  scope: z.string().trim().min(1, "Scope is required"),
  paymentTerms: z.string().trim().default("Payment due within 30 days of invoice."),
  exclusions: z.array(z.string()).optional(),
  validityDays: z.number().int().positive().default(30),
  poReference: z.string().trim().optional(),
});
// Use the INPUT type so fields with defaults are optional for callers.
export type CreateQuoteInput = z.input<typeof createQuoteSchema>;

function token(): string {
  return randomBytes(24).toString("base64url");
}

/**
 * Build a version snapshot from a stored estimate breakdown + quote details.
 */
function snapshotFromEstimate(
  breakdown: EstimateBreakdown,
  input: { hireWeeks: number },
  config: { includedWeeks: number; additionalHirePercent: number; additionalHirePeriodWeeks: number },
  details: { scope: string; paymentTerms: string; exclusions: string[]; notesCustomer: string | null },
): QuoteSnapshot {
  return {
    scope: details.scope,
    lineItems: breakdown.lineItems,
    exclusions: details.exclusions,
    paymentTerms: details.paymentTerms,
    hireWeeksIncluded: config.includedWeeks,
    hireWeeksTotal: input.hireWeeks,
    additionalHireTerms: `${config.additionalHirePercent}% of the scaffold charge for each additional ${config.additionalHirePeriodWeeks}-week period beyond the included ${config.includedWeeks} weeks.`,
    notesCustomer: details.notesCustomer,
    confidence: breakdown.confidence,
    totals: {
      subtotal: breakdown.subtotal,
      additionalHire: breakdown.additionalHireCharge,
      discount: breakdown.discountAmount,
      net: breakdown.net,
      vat: breakdown.vat,
      total: breakdown.total,
    },
  };
}

// ---------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------

export async function createQuoteFromEstimate(
  actor: ActorContext,
  raw: CreateQuoteInput,
) {
  authorize(actor, PERMISSIONS.CRM_MANAGE);
  const tenantId = actor.tenantId!;
  const parsed = createQuoteSchema.parse(raw);

  const estimate = await prisma.estimate.findFirst({
    where: { id: parsed.estimateId, tenantId },
  });
  if (!estimate) throw new Error("Estimate not found");

  const breakdown = estimate.breakdown as unknown as EstimateBreakdown;
  const input = estimate.inputs as unknown as { hireWeeks: number };
  const { getPricingConfig } = await import("@/server/estimator/config");
  const config = await getPricingConfig(tenantId);

  const snapshot = snapshotFromEstimate(breakdown, input, config, {
    scope: parsed.scope,
    paymentTerms: parsed.paymentTerms,
    exclusions: parsed.exclusions ?? DEFAULT_EXCLUSIONS,
    notesCustomer: estimate.notesCustomer,
  });

  const reference = await nextReference(tenantId, "QUOTE");
  const validUntil = new Date();
  validUntil.setDate(validUntil.getDate() + parsed.validityDays);

  const quote = await prisma.$transaction(async (tx) => {
    const created = await tx.quote.create({
      data: {
        tenantId,
        reference,
        customerId: parsed.customerId,
        siteId: parsed.siteId || null,
        estimateId: estimate.id,
        leadId: parsed.leadId || null,
        status: QuoteStatus.DRAFT,
        currentVersion: 1,
        validUntil,
        poReference: parsed.poReference || null,
        publicToken: token(),
        createdByUserId: actor.userId,
      },
    });
    await tx.quoteVersion.create({
      data: {
        tenantId,
        quoteId: created.id,
        version: 1,
        snapshot: snapshot as unknown as Prisma.InputJsonValue,
        subtotal: snapshot.totals.subtotal,
        additionalHire: snapshot.totals.additionalHire,
        discount: snapshot.totals.discount,
        net: snapshot.totals.net,
        vat: snapshot.totals.vat,
        total: snapshot.totals.total,
        createdByUserId: actor.userId,
      },
    });
    await tx.estimate.update({
      where: { id: estimate.id },
      data: { status: EstimateStatus.QUOTED },
    });
    return created;
  });

  await recordAudit({
    action: "quote.created",
    tenantId,
    actorId: actor.userId,
    targetType: "QUOTE",
    targetId: quote.id,
    metadata: { reference, total: snapshot.totals.total },
  });
  return quote;
}

// ---------------------------------------------------------------------------
// Send / revise / decline
// ---------------------------------------------------------------------------

export async function sendQuote(actor: ActorContext, id: string) {
  authorize(actor, PERMISSIONS.CRM_MANAGE);
  const tenantId = actor.tenantId!;
  const db = forTenant(tenantId);

  const quote = await db.quote.update({
    where: { id },
    data: { status: QuoteStatus.SENT, sentAt: new Date() },
  });

  // Advance the linked lead and raise a follow-up task.
  if (quote.leadId) {
    await db.lead.update({
      where: { id: quote.leadId },
      data: { stage: LeadStage.QUOTE_SENT },
    });
  }
  const followUp = new Date();
  followUp.setDate(followUp.getDate() + 3);
  await db.task.create({
    data: {
      tenantId,
      title: `Follow up on quote ${quote.reference}`,
      dueAt: followUp,
      assignedToUserId: actor.userId,
      createdByUserId: actor.userId,
      entityType: "QUOTE",
      entityId: quote.id,
    },
  });

  await recordAudit({
    action: "quote.sent",
    tenantId,
    actorId: actor.userId,
    targetType: "QUOTE",
    targetId: id,
  });
  return quote;
}

export async function declineQuote(
  publicToken: string,
  reason?: string,
) {
  const quote = await prisma.quote.findUnique({ where: { publicToken } });
  if (!quote) throw new Error("Quote not found");
  const updated = await prisma.quote.update({
    where: { id: quote.id },
    data: { status: QuoteStatus.DECLINED, declinedAt: new Date() },
  });
  await recordAudit({
    action: "quote.declined",
    tenantId: quote.tenantId,
    targetType: "QUOTE",
    targetId: quote.id,
    metadata: { reason: reason ?? null },
  });
  return updated;
}

// ---------------------------------------------------------------------------
// Public view + acceptance
// ---------------------------------------------------------------------------

/** Resolve a quote (with current version + branding) by its public token. */
export async function getQuoteByToken(publicToken: string) {
  const quote = await prisma.quote.findUnique({
    where: { publicToken },
    include: {
      customer: true,
      site: true,
      tenant: true,
      versions: true,
      acceptance: true,
    },
  });
  if (!quote) return null;
  const version = quote.versions.find((v) => v.version === quote.currentVersion);
  return { quote, version };
}

/** Mark a quote viewed (idempotent-ish; only advances from SENT). */
export async function markQuoteViewed(publicToken: string) {
  const quote = await prisma.quote.findUnique({ where: { publicToken } });
  if (!quote) return;
  if (quote.status === QuoteStatus.SENT) {
    await prisma.quote.update({
      where: { id: quote.id },
      data: { status: QuoteStatus.VIEWED, viewedAt: new Date() },
    });
    await recordAudit({
      action: "quote.viewed",
      tenantId: quote.tenantId,
      targetType: "QUOTE",
      targetId: quote.id,
    });
  }
}

export const acceptQuoteSchema = z.object({
  signerName: z.string().trim().min(1, "Please enter your name"),
  signerEmail: z.string().trim().email().optional().or(z.literal("")),
  poReference: z.string().trim().optional(),
  signatureData: z.string().min(1, "A signature is required"),
});
export type AcceptQuoteInput = z.infer<typeof acceptQuoteSchema>;

/**
 * Digital acceptance. Transactionally: records the signature, marks the quote
 * ACCEPTED, creates the Job, advances the estimate + lead, and raises an
 * office task. Returns the created job reference. Idempotent-safe: a second
 * acceptance of an already-accepted quote is rejected.
 */
export async function acceptQuote(
  publicToken: string,
  raw: AcceptQuoteInput,
  meta: { ipAddress?: string | null; userAgent?: string | null } = {},
) {
  const parsed = acceptQuoteSchema.parse(raw);

  const quote = await prisma.quote.findUnique({
    where: { publicToken },
    include: { versions: true },
  });
  if (!quote) throw new Error("Quote not found");
  if (quote.status === QuoteStatus.ACCEPTED) {
    throw new Error("This quote has already been accepted.");
  }
  if (quote.status === QuoteStatus.DECLINED) {
    throw new Error("This quote has been declined and can no longer be accepted.");
  }
  if (quote.validUntil && quote.validUntil.getTime() < Date.now()) {
    throw new Error("This quote has expired.");
  }

  const version = quote.versions.find((v) => v.version === quote.currentVersion);
  if (!version) throw new Error("Quote version not found");

  const tenantId = quote.tenantId;
  const contractValue = Number(version.total);
  const snapshot = version.snapshot as unknown as QuoteSnapshot;

  const result = await prisma.$transaction(async (tx) => {
    // Guard against a concurrent acceptance.
    const fresh = await tx.quote.findUnique({ where: { id: quote.id } });
    if (!fresh || fresh.status === QuoteStatus.ACCEPTED) {
      throw new Error("This quote has already been accepted.");
    }

    await tx.quoteAcceptance.create({
      data: {
        tenantId,
        quoteId: quote.id,
        versionId: version.id,
        signerName: parsed.signerName,
        signerEmail: parsed.signerEmail || null,
        poReference: parsed.poReference || null,
        signatureData: parsed.signatureData,
        ipAddress: meta.ipAddress ?? null,
        userAgent: meta.userAgent ?? null,
      },
    });

    await tx.quote.update({
      where: { id: quote.id },
      data: {
        status: QuoteStatus.ACCEPTED,
        acceptedAt: new Date(),
        poReference: parsed.poReference || quote.poReference,
      },
    });

    const job = await createJobFromQuoteTx(tx, {
      tenantId,
      quoteId: quote.id,
      customerId: quote.customerId,
      siteId: quote.siteId,
      estimateId: quote.estimateId,
      leadId: quote.leadId,
      title: snapshot.scope.slice(0, 120),
      scope: snapshot.scope,
      contractValue,
    });

    if (quote.estimateId) {
      await tx.estimate.update({
        where: { id: quote.estimateId },
        data: { status: EstimateStatus.QUOTED },
      });
    }
    if (quote.leadId) {
      await tx.lead.update({
        where: { id: quote.leadId },
        data: { stage: LeadStage.WON, wonAt: new Date() },
      });
    }

    // Office follow-up: schedule the new job.
    await tx.task.create({
      data: {
        tenantId,
        title: `Schedule job ${job.reference} (quote ${quote.reference} accepted)`,
        status: TaskStatus.OPEN,
        entityType: "JOB",
        entityId: job.id,
      },
    });

    return job;
  });

  await recordAudit({
    action: "quote.accepted",
    tenantId,
    targetType: "QUOTE",
    targetId: quote.id,
    ipAddress: meta.ipAddress ?? null,
    metadata: {
      jobId: result.id,
      jobReference: result.reference,
      signer: parsed.signerName,
      contractValue,
    },
  });
  await recordAudit({
    action: "job.created_from_quote",
    tenantId,
    targetType: "JOB",
    targetId: result.id,
    metadata: { quoteId: quote.id },
  });

  return { jobId: result.id, jobReference: result.reference };
}

// ---------------------------------------------------------------------------
// Reads for the office UI
// ---------------------------------------------------------------------------

export async function listQuotes(actor: ActorContext) {
  authorize(actor, PERMISSIONS.CRM_VIEW);
  const db = forTenant(actor.tenantId!);
  return db.quote.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      customer: { select: { name: true } },
      versions: { select: { version: true, total: true } },
    },
  });
}

export async function getQuote(actor: ActorContext, id: string) {
  authorize(actor, PERMISSIONS.CRM_VIEW);
  const db = forTenant(actor.tenantId!);
  return db.quote.findUnique({
    where: { id },
    include: {
      customer: true,
      site: true,
      tenant: true,
      estimate: true,
      versions: { orderBy: { version: "desc" } },
      acceptance: true,
      job: true,
    },
  });
}
