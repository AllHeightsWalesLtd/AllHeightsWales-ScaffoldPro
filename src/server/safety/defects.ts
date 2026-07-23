/**
 * Defect management with corrective actions. Defects drive scaffold compliance:
 * an open major/critical defect makes the scaffold non-compliant until resolved.
 */

import { z } from "zod";
import { DefectSeverity, DefectStatus } from "@prisma/client";
import { forTenant, prisma } from "@/server/db/client";
import { authorize, type ActorContext } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { recordAudit } from "@/server/audit/log";
import { nextReference } from "@/server/commercial/references";
import { recomputeScaffoldStatus } from "./scaffold";

export const raiseDefectSchema = z.object({
  scaffoldId: z.string().min(1),
  inspectionId: z.string().optional(),
  description: z.string().trim().min(1, "Description is required"),
  severity: z.nativeEnum(DefectSeverity),
  responsibleEmployeeId: z.string().optional(),
  targetDate: z.coerce.date().optional(),
});
export type RaiseDefectInput = z.input<typeof raiseDefectSchema>;

export async function raiseDefect(actor: ActorContext, input: RaiseDefectInput) {
  authorize(actor, PERMISSIONS.SAFETY_MANAGE);
  const tenantId = actor.tenantId!;
  const parsed = raiseDefectSchema.parse(input);
  const scaffold = await prisma.scaffold.findFirst({ where: { id: parsed.scaffoldId, tenantId } });
  if (!scaffold) throw new Error("Scaffold not found");

  const reference = await nextReference(tenantId, "DEFECT");
  const defect = await prisma.$transaction(async (tx) => {
    const d = await tx.defect.create({
      data: {
        tenantId,
        scaffoldId: parsed.scaffoldId,
        inspectionId: parsed.inspectionId || null,
        jobId: scaffold.jobId,
        reference,
        description: parsed.description,
        severity: parsed.severity,
        status: DefectStatus.OPEN,
        responsibleEmployeeId: parsed.responsibleEmployeeId || null,
        targetDate: parsed.targetDate ?? null,
        createdByUserId: actor.userId,
      },
    });
    await tx.scaffoldTimelineEvent.create({
      data: {
        tenantId, scaffoldId: parsed.scaffoldId, type: "defect_raised",
        message: `${parsed.severity} defect ${reference} raised: ${parsed.description}.`,
        actorUserId: actor.userId,
      },
    });
    await recomputeScaffoldStatus(tx, parsed.scaffoldId);
    return d;
  });

  await recordAudit({ action: "defect.raised", tenantId, actorId: actor.userId, targetType: "DEFECT", targetId: defect.id, metadata: { severity: parsed.severity } });
  return defect;
}

export async function addCorrectiveAction(
  actor: ActorContext,
  defectId: string,
  input: { description: string; assignedToEmployeeId?: string; dueDate?: Date },
) {
  authorize(actor, PERMISSIONS.SAFETY_MANAGE);
  const tenantId = actor.tenantId!;
  const db = forTenant(tenantId);
  const action = await db.correctiveAction.create({
    data: {
      tenantId, defectId,
      description: input.description,
      assignedToEmployeeId: input.assignedToEmployeeId || null,
      dueDate: input.dueDate ?? null,
    },
  });
  await recordAudit({ action: "defect.corrective_action_added", tenantId, actorId: actor.userId, targetType: "DEFECT", targetId: defectId });
  return action;
}

export async function updateDefectStatus(
  actor: ActorContext,
  defectId: string,
  status: DefectStatus,
  resolution?: string,
) {
  authorize(actor, PERMISSIONS.SAFETY_MANAGE);
  const tenantId = actor.tenantId!;
  const defect = await prisma.defect.findFirst({ where: { id: defectId, tenantId } });
  if (!defect) throw new Error("Defect not found");

  const updated = await prisma.$transaction(async (tx) => {
    const closing = status === DefectStatus.RESOLVED || status === DefectStatus.CLOSED;
    const d = await tx.defect.update({
      where: { id: defectId },
      data: {
        status,
        resolution: resolution ?? defect.resolution,
        resolvedAt: closing ? (defect.resolvedAt ?? new Date()) : null,
      },
    });
    await tx.scaffoldTimelineEvent.create({
      data: {
        tenantId, scaffoldId: defect.scaffoldId, type: "defect_updated",
        message: `Defect ${defect.reference} → ${status.replace(/_/g, " ").toLowerCase()}.${resolution ? ` ${resolution}` : ""}`,
        actorUserId: actor.userId,
      },
    });
    await recomputeScaffoldStatus(tx, defect.scaffoldId);
    return d;
  });

  await recordAudit({ action: "defect.status_changed", tenantId, actorId: actor.userId, targetType: "DEFECT", targetId: defectId, metadata: { status } });
  return updated;
}

export async function getDefect(actor: ActorContext, id: string) {
  authorize(actor, PERMISSIONS.SAFETY_VIEW);
  const db = forTenant(actor.tenantId!);
  return db.defect.findUnique({
    where: { id },
    include: { scaffold: { select: { id: true, reference: true } }, actions: true, inspection: { select: { reference: true } } },
  });
}

export async function outstandingDefects(actor: ActorContext) {
  authorize(actor, PERMISSIONS.SAFETY_VIEW);
  const db = forTenant(actor.tenantId!);
  return db.defect.findMany({
    where: { status: { in: [DefectStatus.OPEN, DefectStatus.IN_PROGRESS] } },
    include: { scaffold: { select: { reference: true } } },
    orderBy: [{ severity: "desc" }, { createdAt: "asc" }],
  });
}
