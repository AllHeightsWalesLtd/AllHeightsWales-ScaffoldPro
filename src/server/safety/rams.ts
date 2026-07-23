/**
 * RAMS (Risk Assessment & Method Statement) service.
 *
 * Reusable templates → job-specific documents with immutable version history,
 * supervisor/owner approval (never AI), and worker acknowledgement signatures.
 * Previous versions are never overwritten.
 */

import { z } from "zod";
import { RamsStatus, SignatureKind, type Prisma } from "@prisma/client";
import { forTenant, prisma } from "@/server/db/client";
import { authorize, hasPermission, AuthorizationError, type ActorContext } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { recordAudit } from "@/server/audit/log";
import { nextReference } from "@/server/commercial/references";
import { addTimelineEvent } from "@/server/jobs/timeline";
import { addSignature, type SignatureInput } from "./signatures";

/** A sensible default RAMS body used when no template is chosen. */
export const DEFAULT_RAMS_CONTENT = {
  hazards: [
    { hazard: "Falls from height", whoAtRisk: "Scaffolders, public", controls: "CISRS-trained operatives, harnesses on unguarded lifts, edge protection", likelihood: 3, severity: 5, riskRating: "Medium" },
    { hazard: "Falling materials / objects", whoAtRisk: "Public, operatives", controls: "Exclusion zone, toe boards, brick guards, no free-fall of materials", likelihood: 3, severity: 4, riskRating: "Medium" },
    { hazard: "Manual handling", whoAtRisk: "Operatives", controls: "Team lifts, mechanical aids, correct technique", likelihood: 3, severity: 3, riskRating: "Low" },
    { hazard: "Overhead power lines / services", whoAtRisk: "Operatives", controls: "Survey, isolation, safe clearances", likelihood: 2, severity: 5, riskRating: "Medium" },
  ],
  methodStatement: [
    { step: 1, description: "Site set-up, permits and exclusion zone established." },
    { step: 2, description: "Deliver and check materials; inspect for damage." },
    { step: 3, description: "Erect base lift to TG20/design; check foundations and sole boards." },
    { step: 4, description: "Build up lifts, tie in, fit guardrails and toe boards to each lift." },
    { step: 5, description: "Fit access, boards, brick guards and complete to spec." },
    { step: 6, description: "Handover inspection and scafftag before use." },
  ],
  ppe: ["Hard hat", "Safety boots", "Hi-vis", "Gloves", "Harness where required"],
};

export const ramsContentSchema = z.object({
  hazards: z.array(z.object({
    hazard: z.string(),
    whoAtRisk: z.string(),
    controls: z.string(),
    likelihood: z.number().optional(),
    severity: z.number().optional(),
    riskRating: z.string().optional(),
  })),
  methodStatement: z.array(z.object({
    step: z.number(),
    description: z.string(),
  })),
  ppe: z.array(z.string()),
});
export type RamsContent = z.infer<typeof ramsContentSchema>;

export async function generateRamsForJob(
  actor: ActorContext,
  jobId: string,
  opts: { title?: string; templateId?: string } = {},
) {
  authorize(actor, PERMISSIONS.SAFETY_MANAGE);
  const tenantId = actor.tenantId!;

  let content: Prisma.InputJsonValue = DEFAULT_RAMS_CONTENT as unknown as Prisma.InputJsonValue;
  if (opts.templateId) {
    const tpl = await prisma.ramsTemplate.findFirst({ where: { id: opts.templateId, tenantId } });
    if (tpl) content = tpl.content as Prisma.InputJsonValue;
  }
  const job = await prisma.job.findFirst({ where: { id: jobId, tenantId } });
  if (!job) throw new Error("Job not found");

  const reference = await nextReference(tenantId, "RAMS");
  const rams = await prisma.$transaction(async (tx) => {
    const doc = await tx.ramsDocument.create({
      data: {
        tenantId,
        jobId,
        reference,
        title: opts.title ?? `RAMS for ${job.reference} — ${job.title}`.slice(0, 160),
        status: RamsStatus.DRAFT,
        currentVersion: 1,
        templateId: opts.templateId ?? null,
        createdByUserId: actor.userId,
      },
    });
    await tx.ramsVersion.create({
      data: { tenantId, ramsId: doc.id, version: 1, content, createdByUserId: actor.userId },
    });
    await addTimelineEvent(tx, {
      tenantId, jobId, type: "rams_generated",
      message: `RAMS ${reference} generated (v1).`, actorUserId: actor.userId,
    });
    return doc;
  });

  await recordAudit({ action: "rams.generated", tenantId, actorId: actor.userId, targetType: "RAMS", targetId: rams.id });
  return rams;
}

/** Create a new immutable version (never overwrites), returns to DRAFT. */
export async function reviseRams(actor: ActorContext, ramsId: string, content: RamsContent) {
  authorize(actor, PERMISSIONS.SAFETY_MANAGE);
  const tenantId = actor.tenantId!;
  const parsed = ramsContentSchema.parse(content);
  const doc = await prisma.ramsDocument.findFirst({ where: { id: ramsId, tenantId } });
  if (!doc) throw new Error("RAMS not found");
  const nextVersion = doc.currentVersion + 1;

  const updated = await prisma.$transaction(async (tx) => {
    await tx.ramsVersion.create({
      data: { tenantId, ramsId, version: nextVersion, content: parsed as unknown as Prisma.InputJsonValue, createdByUserId: actor.userId },
    });
    return tx.ramsDocument.update({
      where: { id: ramsId },
      data: { currentVersion: nextVersion, status: RamsStatus.DRAFT },
    });
  });
  await recordAudit({ action: "rams.revised", tenantId, actorId: actor.userId, targetType: "RAMS", targetId: ramsId, metadata: { version: nextVersion } });
  return updated;
}

export async function submitRamsForApproval(actor: ActorContext, ramsId: string) {
  authorize(actor, PERMISSIONS.SAFETY_MANAGE);
  const db = forTenant(actor.tenantId!);
  return db.ramsDocument.update({ where: { id: ramsId }, data: { status: RamsStatus.AWAITING_APPROVAL } });
}

/** Approve the current version (competent human only — never AI). */
export async function approveRams(actor: ActorContext, ramsId: string, signature: SignatureInput) {
  authorize(actor, PERMISSIONS.SAFETY_MANAGE);
  const tenantId = actor.tenantId!;
  const db = forTenant(tenantId);
  const doc = await db.ramsDocument.findUnique({ where: { id: ramsId }, include: { versions: true } });
  if (!doc) throw new Error("RAMS not found");
  const current = doc.versions.find((v) => v.version === doc.currentVersion);
  if (!current) throw new Error("RAMS version missing");

  await addSignature(db, {
    tenantId, entityType: "RAMS_VERSION", entityId: current.id,
    kind: SignatureKind.APPROVAL,
    input: { ...signature, userId: actor.userId, role: "APPROVER" },
  });
  const updated = await db.ramsDocument.update({ where: { id: ramsId }, data: { status: RamsStatus.APPROVED } });
  await addTimelineEvent(db, {
    tenantId, jobId: doc.jobId, type: "rams_approved",
    message: `RAMS ${doc.reference} approved (v${doc.currentVersion}).`, actorUserId: actor.userId,
  });
  await recordAudit({ action: "rams.approved", tenantId, actorId: actor.userId, targetType: "RAMS", targetId: ramsId });
  return updated;
}

/** A worker acknowledges (signs) the current approved RAMS version. */
export async function acknowledgeRams(
  actor: ActorContext,
  ramsId: string,
  input: SignatureInput & { employeeId: string },
) {
  // Workers acknowledging their own RAMS need self-service; managers can record for others.
  if (!hasPermission(actor, PERMISSIONS.SELF_SERVICE) && !hasPermission(actor, PERMISSIONS.SAFETY_MANAGE)) {
    throw new AuthorizationError(PERMISSIONS.SELF_SERVICE);
  }
  const tenantId = actor.tenantId!;
  const db = forTenant(tenantId);
  const doc = await db.ramsDocument.findUnique({ where: { id: ramsId }, include: { versions: true } });
  if (!doc) throw new Error("RAMS not found");
  if (doc.status !== RamsStatus.APPROVED) throw new Error("RAMS must be approved before workers can sign.");
  const current = doc.versions.find((v) => v.version === doc.currentVersion);
  if (!current) throw new Error("RAMS version missing");

  const sig = await addSignature(db, {
    tenantId, entityType: "RAMS_VERSION", entityId: current.id,
    kind: SignatureKind.ACKNOWLEDGEMENT,
    input: { ...input, userId: actor.userId },
  });
  await addTimelineEvent(db, {
    tenantId, jobId: doc.jobId, type: "rams_signed",
    message: `${input.signerName} signed RAMS ${doc.reference}.`, actorUserId: actor.userId,
  });
  return sig;
}

export async function getRams(actor: ActorContext, ramsId: string) {
  authorize(actor, PERMISSIONS.SAFETY_VIEW);
  const db = forTenant(actor.tenantId!);
  const doc = await db.ramsDocument.findUnique({
    where: { id: ramsId },
    include: { versions: { orderBy: { version: "desc" } }, job: { select: { id: true, reference: true, title: true } } },
  });
  if (!doc) return null;
  const current = doc.versions.find((v) => v.version === doc.currentVersion) ?? null;
  const signatures = current
    ? await db.signature.findMany({ where: { entityType: "RAMS_VERSION", entityId: current.id }, orderBy: { signedAt: "asc" } })
    : [];
  return { doc, current, signatures };
}

export async function listRamsForJob(actor: ActorContext, jobId: string) {
  authorize(actor, PERMISSIONS.SAFETY_VIEW);
  const db = forTenant(actor.tenantId!);
  return db.ramsDocument.findMany({ where: { jobId }, orderBy: { createdAt: "desc" } });
}
