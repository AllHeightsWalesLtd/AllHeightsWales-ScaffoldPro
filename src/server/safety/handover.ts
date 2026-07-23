/**
 * Digital handover. Completing a handover captures the customer signature and
 * automatically creates the Scaffold Digital Twin (with QR token), starts the
 * hire, and schedules the initial inspection — all in one transaction.
 */

import { z } from "zod";
import { SignatureKind, InspectionType, JobStatus } from "@prisma/client";
import { forTenant, prisma } from "@/server/db/client";
import { authorize, type ActorContext } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { recordAudit } from "@/server/audit/log";
import { nextReference } from "@/server/commercial/references";
import { addTimelineEvent } from "@/server/jobs/timeline";
import { addSignature } from "./signatures";
import { newQrToken } from "./scaffold";
import { createInspectionTx } from "./inspections";

export const completeHandoverSchema = z.object({
  customerName: z.string().trim().min(1, "Customer name is required"),
  supervisorEmployeeId: z.string().optional(),
  notes: z.string().trim().optional(),
  signature: z.object({
    signerName: z.string().min(1, "Signature name is required"),
    signatureData: z.string().min(1, "A signature is required"),
  }),
  scaffold: z.object({
    scaffoldType: z.string().trim().optional(),
    description: z.string().trim().optional(),
    lengthMetres: z.number().nonnegative().optional(),
    widthMetres: z.number().nonnegative().optional(),
    lifts: z.number().int().nonnegative().optional(),
    gpsLat: z.number().optional(),
    gpsLng: z.number().optional(),
    address: z.string().trim().optional(),
  }).default({}),
});
export type CompleteHandoverInput = z.input<typeof completeHandoverSchema>;

export async function completeHandover(
  actor: ActorContext,
  jobId: string,
  input: CompleteHandoverInput,
  meta: { ipAddress?: string | null } = {},
) {
  authorize(actor, PERMISSIONS.SAFETY_MANAGE);
  const tenantId = actor.tenantId!;
  const parsed = completeHandoverSchema.parse(input);

  const job = await prisma.job.findFirst({ where: { id: jobId, tenantId }, include: { site: true } });
  if (!job) throw new Error("Job not found");

  const handoverRef = await nextReference(tenantId, "HANDOVER");
  const scaffoldRef = await nextReference(tenantId, "SCAFFOLD");
  const qrToken = newQrToken();

  const result = await prisma.$transaction(async (tx) => {
    const handover = await tx.handover.create({
      data: {
        tenantId, jobId, reference: handoverRef,
        customerName: parsed.customerName,
        supervisorEmployeeId: parsed.supervisorEmployeeId || job.supervisorEmployeeId || null,
        notes: parsed.notes || null,
        completedAt: new Date(),
        createdByUserId: actor.userId,
      },
    });

    await addSignature(tx, {
      tenantId, entityType: "HANDOVER", entityId: handover.id,
      kind: SignatureKind.CUSTOMER,
      input: { signerName: parsed.signature.signerName, signatureData: parsed.signature.signatureData, ipAddress: meta.ipAddress ?? undefined },
    });

    const scaffold = await tx.scaffold.create({
      data: {
        tenantId, reference: scaffoldRef, jobId,
        customerId: job.customerId, siteId: job.siteId,
        handoverId: handover.id, qrToken,
        scaffoldType: parsed.scaffold.scaffoldType || null,
        description: parsed.scaffold.description || null,
        lengthMetres: parsed.scaffold.lengthMetres ?? null,
        widthMetres: parsed.scaffold.widthMetres ?? null,
        lifts: parsed.scaffold.lifts ?? null,
        gpsLat: parsed.scaffold.gpsLat ?? null,
        gpsLng: parsed.scaffold.gpsLng ?? null,
        address: parsed.scaffold.address || job.site?.name || null,
        supervisorEmployeeId: parsed.supervisorEmployeeId || job.supervisorEmployeeId || null,
        status: "ON_HIRE",
        hireStart: new Date(),
        createdByUserId: actor.userId,
      },
    });

    await tx.scaffoldTimelineEvent.create({
      data: { tenantId, scaffoldId: scaffold.id, type: "created", message: `Scaffold ${scaffoldRef} created on handover ${handoverRef}. Hire started.`, actorUserId: actor.userId },
    });

    // Initial inspection, scheduled immediately.
    const inspection = await createInspectionTx(tx, {
      tenantId, scaffoldId: scaffold.id, jobId,
      type: InspectionType.INITIAL, scheduledFor: new Date(), createdByUserId: actor.userId,
    });

    // Advance the job to on-hire and record the timeline.
    await tx.job.update({ where: { id: jobId }, data: { status: JobStatus.ON_HIRE } });
    await addTimelineEvent(tx, {
      tenantId, jobId, type: "handover_completed",
      message: `Handover ${handoverRef} completed; scaffold ${scaffoldRef} created and hire started.`,
      actorUserId: actor.userId,
    });

    return { handover, scaffold, inspection };
  });

  await recordAudit({ action: "handover.completed", tenantId, actorId: actor.userId, targetType: "HANDOVER", targetId: result.handover.id, metadata: { scaffoldId: result.scaffold.id } });
  await recordAudit({ action: "scaffold.created", tenantId, actorId: actor.userId, targetType: "SCAFFOLD", targetId: result.scaffold.id });
  return result;
}

export async function getHandover(actor: ActorContext, id: string) {
  authorize(actor, PERMISSIONS.SAFETY_VIEW);
  const db = forTenant(actor.tenantId!);
  const handover = await db.handover.findUnique({
    where: { id },
    include: { job: { select: { reference: true } }, scaffold: { select: { id: true, reference: true } } },
  });
  if (!handover) return null;
  const signatures = await db.signature.findMany({ where: { entityType: "HANDOVER", entityId: id } });
  return { handover, signatures };
}
