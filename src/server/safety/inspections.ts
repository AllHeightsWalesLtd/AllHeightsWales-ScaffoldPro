/**
 * Scaffold inspections. Supports initial, 7-day, post-alteration, post-severe-
 * weather, defect-follow-up and customer-requested inspections. Completing an
 * inspection automatically schedules the next required (7-day) inspection.
 */

import { z } from "zod";
import {
  InspectionType,
  InspectionStatus,
  InspectionResult,
  SignatureKind,
  DefectSeverity,
  type Prisma,
} from "@prisma/client";
import { forTenant, prisma } from "@/server/db/client";
import { authorize, type ActorContext } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { recordAudit } from "@/server/audit/log";
import { nextReference } from "@/server/commercial/references";
import { addSignature, type SignatureInput } from "./signatures";
import { recomputeScaffoldStatus } from "./scaffold";

export const DEFAULT_CHECKLIST = [
  { label: "Foundations, sole boards and base plates sound", checked: false },
  { label: "Standards plumb and correctly spaced", checked: false },
  { label: "Ledgers and transoms level and secure", checked: false },
  { label: "Bracing complete (façade and ledger)", checked: false },
  { label: "Ties adequate and secure", checked: false },
  { label: "Boards fully supported, no traps, no gaps", checked: false },
  { label: "Guardrails and toe boards to all lifts", checked: false },
  { label: "Safe access (ladders/stairs) provided", checked: false },
  { label: "Scafftag present and up to date", checked: false },
  { label: "No unauthorised alterations", checked: false },
];

/** Create an inspection within a transaction (used by handover + createInspection). */
export async function createInspectionTx(
  tx: Prisma.TransactionClient,
  params: {
    tenantId: string;
    scaffoldId: string;
    jobId: string | null;
    type: InspectionType;
    scheduledFor: Date;
    inspectorEmployeeId?: string | null;
    createdByUserId?: string | null;
  },
) {
  const reference = await nextReference(params.tenantId, "INSPECTION", tx);
  const inspection = await tx.inspection.create({
    data: {
      tenantId: params.tenantId,
      scaffoldId: params.scaffoldId,
      jobId: params.jobId,
      reference,
      type: params.type,
      status: InspectionStatus.SCHEDULED,
      scheduledFor: params.scheduledFor,
      inspectorEmployeeId: params.inspectorEmployeeId ?? null,
      createdByUserId: params.createdByUserId ?? null,
    },
  });
  await tx.scaffoldTimelineEvent.create({
    data: {
      tenantId: params.tenantId,
      scaffoldId: params.scaffoldId,
      type: "inspection_scheduled",
      message: `${label(params.type)} inspection ${reference} scheduled for ${params.scheduledFor.toDateString()}.`,
      actorUserId: params.createdByUserId ?? null,
    },
  });
  return inspection;
}

function label(t: InspectionType): string {
  return t.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
}

export async function createInspection(
  actor: ActorContext,
  scaffoldId: string,
  input: { type: InspectionType; scheduledFor: Date; inspectorEmployeeId?: string },
) {
  authorize(actor, PERMISSIONS.SAFETY_MANAGE);
  const tenantId = actor.tenantId!;
  const scaffold = await prisma.scaffold.findFirst({ where: { id: scaffoldId, tenantId } });
  if (!scaffold) throw new Error("Scaffold not found");
  const inspection = await prisma.$transaction((tx) =>
    createInspectionTx(tx, {
      tenantId, scaffoldId, jobId: scaffold.jobId,
      type: input.type, scheduledFor: input.scheduledFor,
      inspectorEmployeeId: input.inspectorEmployeeId ?? null,
      createdByUserId: actor.userId,
    }),
  );
  await recordAudit({ action: "inspection.created", tenantId, actorId: actor.userId, targetType: "INSPECTION", targetId: inspection.id });
  return inspection;
}

export const completeInspectionSchema = z.object({
  checklist: z.array(z.object({ label: z.string(), checked: z.boolean(), note: z.string().optional() })),
  result: z.nativeEnum(InspectionResult),
  notes: z.string().trim().optional(),
  signature: z.object({
    signerName: z.string().min(1),
    signatureData: z.string().min(1),
    employeeId: z.string().optional(),
  }),
  defects: z.array(z.object({
    description: z.string().min(1),
    severity: z.nativeEnum(DefectSeverity),
  })).default([]),
});
export type CompleteInspectionInput = z.input<typeof completeInspectionSchema>;

/** Complete an inspection: record result + signature, raise any defects, and
 * automatically schedule the next 7-day inspection. */
export async function completeInspection(
  actor: ActorContext,
  inspectionId: string,
  input: CompleteInspectionInput,
) {
  authorize(actor, PERMISSIONS.SAFETY_MANAGE);
  const tenantId = actor.tenantId!;
  const parsed = completeInspectionSchema.parse(input);
  const insp = await prisma.inspection.findFirst({ where: { id: inspectionId, tenantId } });
  if (!insp) throw new Error("Inspection not found");
  if (insp.status === InspectionStatus.COMPLETED) throw new Error("Inspection already completed.");

  const result = await prisma.$transaction(async (tx) => {
    const completedAt = new Date();

    // Raise defects found during the inspection.
    for (const d of parsed.defects) {
      const defRef = await nextReference(tenantId, "DEFECT", tx);
      await tx.defect.create({
        data: {
          tenantId, scaffoldId: insp.scaffoldId, inspectionId: insp.id, jobId: insp.jobId,
          reference: defRef, description: d.description, severity: d.severity, status: "OPEN",
          createdByUserId: actor.userId,
        },
      });
    }

    // Schedule the next 7-day inspection.
    const nextDue = new Date(completedAt.getTime() + 7 * 86400_000);
    const next = await createInspectionTx(tx, {
      tenantId, scaffoldId: insp.scaffoldId, jobId: insp.jobId,
      type: InspectionType.SEVEN_DAY, scheduledFor: nextDue, createdByUserId: actor.userId,
    });

    const updated = await tx.inspection.update({
      where: { id: insp.id },
      data: {
        status: InspectionStatus.COMPLETED,
        completedAt,
        checklist: parsed.checklist as unknown as Prisma.InputJsonValue,
        result: parsed.result,
        notes: parsed.notes ?? null,
        nextInspectionId: next.id,
      },
    });

    await addSignature(tx, {
      tenantId, entityType: "INSPECTION", entityId: insp.id,
      kind: SignatureKind.INSPECTOR,
      input: { signerName: parsed.signature.signerName, signatureData: parsed.signature.signatureData, employeeId: parsed.signature.employeeId, userId: actor.userId, role: "INSPECTOR" },
    });

    await tx.scaffoldTimelineEvent.create({
      data: {
        tenantId, scaffoldId: insp.scaffoldId, type: "inspection_completed",
        message: `Inspection ${insp.reference} completed — ${parsed.result.replace(/_/g, " ").toLowerCase()}. ${parsed.defects.length} defect(s) raised. Next due ${nextDue.toDateString()}.`,
        actorUserId: actor.userId,
      },
    });

    await recomputeScaffoldStatus(tx, insp.scaffoldId);
    return { inspection: updated, next };
  });

  await recordAudit({ action: "inspection.completed", tenantId, actorId: actor.userId, targetType: "INSPECTION", targetId: insp.id, metadata: { result: parsed.result, defects: parsed.defects.length, nextInspectionId: result.next.id } });
  return result;
}

export async function getInspection(actor: ActorContext, id: string) {
  authorize(actor, PERMISSIONS.SAFETY_VIEW);
  const db = forTenant(actor.tenantId!);
  const inspection = await db.inspection.findUnique({
    where: { id },
    include: { scaffold: { select: { id: true, reference: true } }, defects: true },
  });
  if (!inspection) return null;
  const signatures = await db.signature.findMany({ where: { entityType: "INSPECTION", entityId: id } });
  return { inspection, signatures };
}

/** Inspections due soon or overdue, for the compliance dashboard. Overdue is
 * date-based (before today) since inspections run on a daily cadence. */
export async function inspectionQueues(actor: ActorContext) {
  authorize(actor, PERMISSIONS.SAFETY_VIEW);
  const db = forTenant(actor.tenantId!);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const soon = new Date(today.getTime() + 3 * 86400_000);
  const [dueSoon, overdue] = await Promise.all([
    db.inspection.findMany({
      where: { status: "SCHEDULED", scheduledFor: { gte: today, lte: soon } },
      include: { scaffold: { select: { reference: true } } },
      orderBy: { scheduledFor: "asc" },
    }),
    db.inspection.findMany({
      where: { status: "SCHEDULED", scheduledFor: { lt: today } },
      include: { scaffold: { select: { reference: true } } },
      orderBy: { scheduledFor: "asc" },
    }),
  ]);
  return { dueSoon, overdue };
}
