/**
 * Plant & equipment (forklifts, generators, lifting gear) with statutory
 * inspections: LOLER, PUWER, service, calibration, PAT — and expiry alerts.
 */

import { z } from "zod";
import { PlantType, PlantInspectionType, PlantInspectionStatus } from "@prisma/client";
import { forTenant } from "@/server/db/client";
import { authorize, type ActorContext } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { recordAudit } from "@/server/audit/log";
import { nextReference } from "@/server/commercial/references";

export const plantInputSchema = z.object({
  type: z.nativeEnum(PlantType),
  name: z.string().trim().min(1, "Name is required"),
  serialNumber: z.string().trim().optional(),
  location: z.string().trim().optional(),
});
export type PlantInput = z.input<typeof plantInputSchema>;

export async function createPlant(actor: ActorContext, input: PlantInput) {
  authorize(actor, PERMISSIONS.FLEET_MANAGE);
  const tenantId = actor.tenantId!;
  const parsed = plantInputSchema.parse(input);
  const reference = await nextReference(tenantId, "PLANT");
  const db = forTenant(tenantId);
  const plant = await db.plantItem.create({
    data: { tenantId, reference, type: parsed.type, name: parsed.name, serialNumber: parsed.serialNumber || null, location: parsed.location || null },
  });
  await recordAudit({ action: "plant.created", tenantId, actorId: actor.userId, targetType: "PLANT", targetId: plant.id });
  return plant;
}

export async function schedulePlantInspection(
  actor: ActorContext,
  plantItemId: string,
  input: { type: PlantInspectionType; dueAt: Date },
) {
  authorize(actor, PERMISSIONS.FLEET_MANAGE);
  const tenantId = actor.tenantId!;
  const db = forTenant(tenantId);
  const insp = await db.plantInspection.create({
    data: { tenantId, plantItemId, type: input.type, dueAt: input.dueAt, status: PlantInspectionStatus.SCHEDULED },
  });
  await recordAudit({ action: "plant.inspection_scheduled", tenantId, actorId: actor.userId, targetType: "PLANT", targetId: plantItemId, metadata: { type: input.type } });
  return insp;
}

export async function completePlantInspection(
  actor: ActorContext,
  inspectionId: string,
  input: { passed: boolean; certificateRef?: string; notes?: string; nextDueMonths?: number },
) {
  authorize(actor, PERMISSIONS.FLEET_MANAGE);
  const tenantId = actor.tenantId!;
  const db = forTenant(tenantId);
  const insp = await db.plantInspection.findUnique({ where: { id: inspectionId } });
  if (!insp) throw new Error("Inspection not found");
  const updated = await db.plantInspection.update({
    where: { id: inspectionId },
    data: { status: input.passed ? "PASSED" : "FAILED", inspectedAt: new Date(), certificateRef: input.certificateRef ?? null, notes: input.notes ?? null },
  });
  // Schedule the next inspection of the same type.
  if (input.passed) {
    const months = input.nextDueMonths ?? (insp.type === "LOLER" ? 6 : 12);
    const dueAt = new Date();
    dueAt.setMonth(dueAt.getMonth() + months);
    await db.plantInspection.create({ data: { tenantId, plantItemId: insp.plantItemId, type: insp.type, dueAt, status: "SCHEDULED" } });
  } else {
    await db.plantItem.update({ where: { id: insp.plantItemId }, data: { available: false } });
  }
  await recordAudit({ action: "plant.inspection_completed", tenantId, actorId: actor.userId, targetType: "PLANT", targetId: insp.plantItemId, metadata: { passed: input.passed } });
  return updated;
}

export async function listPlant(actor: ActorContext) {
  authorize(actor, PERMISSIONS.JOB_VIEW);
  const db = forTenant(actor.tenantId!);
  const items = await db.plantItem.findMany({
    orderBy: { name: "asc" },
    include: { inspections: { where: { status: "SCHEDULED" }, orderBy: { dueAt: "asc" }, take: 1 } },
  });
  return items.map((p) => ({ ...p, nextInspection: p.inspections[0] ?? null }));
}

export async function getPlant(actor: ActorContext, id: string) {
  authorize(actor, PERMISSIONS.JOB_VIEW);
  const db = forTenant(actor.tenantId!);
  return db.plantItem.findUnique({
    where: { id },
    include: { inspections: { orderBy: { dueAt: "desc" } } },
  });
}

/** Plant inspections due or overdue within 30 days (compliance alerts). */
export async function plantInspectionAlerts(actor: ActorContext) {
  authorize(actor, PERMISSIONS.JOB_VIEW);
  const db = forTenant(actor.tenantId!);
  const soon = new Date(Date.now() + 30 * 86400_000);
  return db.plantInspection.findMany({
    where: { status: "SCHEDULED", dueAt: { lte: soon } },
    include: { plant: { select: { name: true, reference: true } } },
    orderBy: { dueAt: "asc" },
  });
}
