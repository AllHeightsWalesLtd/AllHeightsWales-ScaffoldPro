/**
 * Toolbox talks & site inductions. Workers sign digitally; attendance,
 * date/time, supervisor, linked job and RAMS are all captured.
 */

import { z } from "zod";
import { BriefingType, SignatureKind } from "@prisma/client";
import { forTenant, prisma } from "@/server/db/client";
import { authorize, hasPermission, AuthorizationError, type ActorContext } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { recordAudit } from "@/server/audit/log";
import { nextReference } from "@/server/commercial/references";
import { addTimelineEvent } from "@/server/jobs/timeline";
import { addSignature, type SignatureInput } from "./signatures";

export const briefingInputSchema = z.object({
  type: z.nativeEnum(BriefingType).default(BriefingType.TOOLBOX_TALK),
  title: z.string().trim().min(1, "Title is required"),
  content: z.string().trim().min(1, "Content is required"),
  ramsId: z.string().optional(),
  supervisorEmployeeId: z.string().optional(),
});
export type BriefingInput = z.input<typeof briefingInputSchema>;

export async function createBriefing(actor: ActorContext, jobId: string, input: BriefingInput) {
  authorize(actor, PERMISSIONS.SAFETY_MANAGE);
  const tenantId = actor.tenantId!;
  const parsed = briefingInputSchema.parse(input);
  const reference = await nextReference(tenantId, "BRIEFING");
  const db = forTenant(tenantId);
  const briefing = await db.safetyBriefing.create({
    data: {
      tenantId, jobId, reference,
      type: parsed.type,
      title: parsed.title,
      content: parsed.content,
      ramsId: parsed.ramsId || null,
      supervisorEmployeeId: parsed.supervisorEmployeeId || null,
      createdByUserId: actor.userId,
    },
  });
  await addTimelineEvent(db, {
    tenantId, jobId, type: "briefing_created",
    message: `${parsed.type === "SITE_INDUCTION" ? "Site induction" : "Toolbox talk"} "${parsed.title}" delivered.`,
    actorUserId: actor.userId,
  });
  await recordAudit({ action: "briefing.created", tenantId, actorId: actor.userId, targetType: "BRIEFING", targetId: briefing.id });
  return briefing;
}

export async function signBriefing(
  actor: ActorContext,
  briefingId: string,
  input: SignatureInput & { employeeId?: string },
) {
  if (!hasPermission(actor, PERMISSIONS.SELF_SERVICE) && !hasPermission(actor, PERMISSIONS.SAFETY_MANAGE)) {
    throw new AuthorizationError(PERMISSIONS.SELF_SERVICE);
  }
  const tenantId = actor.tenantId!;
  const db = forTenant(tenantId);
  const briefing = await db.safetyBriefing.findUnique({ where: { id: briefingId } });
  if (!briefing) throw new Error("Briefing not found");
  const sig = await addSignature(db, {
    tenantId, entityType: "BRIEFING", entityId: briefingId,
    kind: SignatureKind.ACKNOWLEDGEMENT, input: { ...input, userId: actor.userId },
  });
  await addTimelineEvent(db, {
    tenantId, jobId: briefing.jobId, type: "briefing_signed",
    message: `${input.signerName} signed "${briefing.title}".`, actorUserId: actor.userId,
  });
  return sig;
}

export async function getBriefing(actor: ActorContext, id: string) {
  authorize(actor, PERMISSIONS.SAFETY_VIEW);
  const db = forTenant(actor.tenantId!);
  const briefing = await db.safetyBriefing.findUnique({
    where: { id },
    include: { job: { select: { id: true, reference: true } } },
  });
  if (!briefing) return null;
  const signatures = await db.signature.findMany({
    where: { entityType: "BRIEFING", entityId: id }, orderBy: { signedAt: "asc" },
  });
  return { briefing, signatures };
}

export async function listBriefingsForJob(actor: ActorContext, jobId: string) {
  authorize(actor, PERMISSIONS.SAFETY_VIEW);
  const db = forTenant(actor.tenantId!);
  const briefings = await db.safetyBriefing.findMany({ where: { jobId }, orderBy: { createdAt: "desc" } });
  const counts = await Promise.all(
    briefings.map((b) =>
      prisma.signature.count({ where: { tenantId: actor.tenantId!, entityType: "BRIEFING", entityId: b.id } }),
    ),
  );
  return briefings.map((b, i) => ({ ...b, signatureCount: counts[i] ?? 0 }));
}
