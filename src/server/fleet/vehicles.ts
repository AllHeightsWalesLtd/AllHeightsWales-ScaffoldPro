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
