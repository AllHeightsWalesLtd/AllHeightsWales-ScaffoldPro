/**
 * Fleet service (lightweight for Phase 3 — planning + allocation). Full fleet
 * management (MOT, service, defects, fuel) arrives in Phase 5.
 */

import { z } from "zod";
import { forTenant } from "@/server/db/client";
import { authorize, type ActorContext } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { recordAudit } from "@/server/audit/log";
import { nextReference } from "@/server/commercial/references";

export const vehicleInputSchema = z.object({
  registration: z.string().trim().min(1, "Registration is required"),
  make: z.string().trim().optional(),
  model: z.string().trim().optional(),
  type: z.string().trim().optional(),
  available: z.boolean().default(true),
});
export type VehicleInput = z.input<typeof vehicleInputSchema>;

export async function createVehicle(actor: ActorContext, input: VehicleInput) {
  authorize(actor, PERMISSIONS.FLEET_MANAGE);
  const tenantId = actor.tenantId!;
  const parsed = vehicleInputSchema.parse(input);
  const reference = await nextReference(tenantId, "VEHICLE");
  const db = forTenant(tenantId);
  const vehicle = await db.vehicle.create({
    data: {
      tenantId,
      reference,
      registration: parsed.registration,
      make: parsed.make || null,
      model: parsed.model || null,
      type: parsed.type || null,
      available: parsed.available,
    },
  });
  await recordAudit({
    action: "vehicle.created",
    tenantId,
    actorId: actor.userId,
    targetType: "VEHICLE",
    targetId: vehicle.id,
  });
  return vehicle;
}

export async function listVehicles(actor: ActorContext) {
  authorize(actor, PERMISSIONS.JOB_VIEW);
  const db = forTenant(actor.tenantId!);
  return db.vehicle.findMany({ orderBy: { registration: "asc" } });
}

export async function getVehicle(actor: ActorContext, id: string) {
  authorize(actor, PERMISSIONS.JOB_VIEW);
  const db = forTenant(actor.tenantId!);
  return db.vehicle.findUnique({
    where: { id },
    include: {
      defects: { orderBy: { reportedAt: "desc" } },
      checks: { orderBy: { checkedAt: "desc" }, take: 10 },
      fuelLogs: { orderBy: { filledAt: "desc" }, take: 10 },
      assignments: { orderBy: { startDate: "desc" }, take: 10, include: { job: { select: { reference: true } } } },
    },
  });
}

export async function updateVehicleDetails(
  actor: ActorContext,
  id: string,
  input: { mileage?: number; fuelType?: string; motExpiry?: Date; taxExpiry?: Date; insuranceExpiry?: Date; nextServiceAt?: Date },
) {
  authorize(actor, PERMISSIONS.FLEET_MANAGE);
  const db = forTenant(actor.tenantId!);
  const vehicle = await db.vehicle.update({
    where: { id },
    data: {
      mileage: input.mileage ?? undefined,
      fuelType: input.fuelType ?? undefined,
      motExpiry: input.motExpiry ?? undefined,
      taxExpiry: input.taxExpiry ?? undefined,
      insuranceExpiry: input.insuranceExpiry ?? undefined,
      nextServiceAt: input.nextServiceAt ?? undefined,
    },
  });
  await recordAudit({ action: "vehicle.updated", tenantId: actor.tenantId, actorId: actor.userId, targetType: "VEHICLE", targetId: id });
  return vehicle;
}

export async function reportVehicleDefect(
  actor: ActorContext,
  vehicleId: string,
  input: { description: string; severity?: string },
) {
  // Workers can report defects; managers too.
  const tenantId = actor.tenantId!;
  const db = forTenant(tenantId);
  const defect = await db.vehicleDefect.create({
    data: { tenantId, vehicleId, description: input.description, severity: input.severity ?? null, reportedByUserId: actor.userId },
  });
  // A reported critical defect takes the vehicle out of service.
  if (input.severity === "critical") {
    await db.vehicle.update({ where: { id: vehicleId }, data: { available: false } });
  }
  await recordAudit({ action: "vehicle.defect_reported", tenantId, actorId: actor.userId, targetType: "VEHICLE", targetId: vehicleId, metadata: { severity: input.severity } });
  return defect;
}

export async function resolveVehicleDefect(actor: ActorContext, defectId: string) {
  authorize(actor, PERMISSIONS.FLEET_MANAGE);
  const db = forTenant(actor.tenantId!);
  const defect = await db.vehicleDefect.update({
    where: { id: defectId },
    data: { status: "RESOLVED", resolvedAt: new Date() },
  });
  // Return the vehicle to service if it has no remaining open defects.
  const remaining = await db.vehicleDefect.count({ where: { vehicleId: defect.vehicleId, status: { not: "RESOLVED" } } });
  if (remaining === 0) await db.vehicle.update({ where: { id: defect.vehicleId }, data: { available: true } });
  await recordAudit({ action: "vehicle.defect_resolved", tenantId: actor.tenantId, actorId: actor.userId, targetType: "VEHICLE", targetId: defect.vehicleId });
  return defect;
}

export async function logVehicleCheck(
  actor: ActorContext,
  vehicleId: string,
  input: { mileage?: number; passed: boolean; notes?: string },
) {
  const tenantId = actor.tenantId!;
  const db = forTenant(tenantId);
  const check = await db.vehicleCheck.create({
    data: { tenantId, vehicleId, checkedByUserId: actor.userId, mileage: input.mileage ?? null, passed: input.passed, notes: input.notes ?? null },
  });
  if (input.mileage) await db.vehicle.update({ where: { id: vehicleId }, data: { mileage: input.mileage } });
  await recordAudit({ action: "vehicle.check_logged", tenantId, actorId: actor.userId, targetType: "VEHICLE", targetId: vehicleId });
  return check;
}

export async function logFuel(
  actor: ActorContext,
  vehicleId: string,
  input: { litres?: number; cost: number; mileage?: number; jobId?: string },
) {
  const tenantId = actor.tenantId!;
  const db = forTenant(tenantId);
  const log = await db.fuelLog.create({
    data: { tenantId, vehicleId, litres: input.litres ?? null, cost: input.cost, mileage: input.mileage ?? null, jobId: input.jobId ?? null },
  });
  await recordAudit({ action: "vehicle.fuel_logged", tenantId, actorId: actor.userId, targetType: "VEHICLE", targetId: vehicleId, metadata: { cost: input.cost } });
  return log;
}

/** Fleet compliance alerts: MOT / tax / insurance / service due within 30 days. */
export async function fleetAlerts(actor: ActorContext) {
  authorize(actor, PERMISSIONS.JOB_VIEW);
  const db = forTenant(actor.tenantId!);
  const soon = new Date(Date.now() + 30 * 86400_000);
  const vehicles = await db.vehicle.findMany({
    include: { _count: { select: { defects: { where: { status: { not: "RESOLVED" } } } } } },
  });
  const alerts: { vehicleId: string; registration: string; issue: string }[] = [];
  for (const v of vehicles) {
    if (v.motExpiry && v.motExpiry <= soon) alerts.push({ vehicleId: v.id, registration: v.registration, issue: `MOT ${v.motExpiry < new Date() ? "expired" : "due"}` });
    if (v.taxExpiry && v.taxExpiry <= soon) alerts.push({ vehicleId: v.id, registration: v.registration, issue: `Tax ${v.taxExpiry < new Date() ? "expired" : "due"}` });
    if (v.insuranceExpiry && v.insuranceExpiry <= soon) alerts.push({ vehicleId: v.id, registration: v.registration, issue: "Insurance due" });
    if (v.nextServiceAt && v.nextServiceAt <= soon) alerts.push({ vehicleId: v.id, registration: v.registration, issue: "Service due" });
    if (v._count.defects > 0) alerts.push({ vehicleId: v.id, registration: v.registration, issue: `${v._count.defects} open defect(s)` });
  }
  return alerts;
}
