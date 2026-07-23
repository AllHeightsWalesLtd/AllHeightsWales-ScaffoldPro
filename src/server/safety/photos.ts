/**
 * Photos for safety entities (inspections, defects, handovers, scaffolds).
 * Polymorphic; stores a data URL for now (replaced by the storage service in a
 * later phase).
 */

import { z } from "zod";
import { forTenant } from "@/server/db/client";
import { hasPermission, AuthorizationError, type ActorContext } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";

export type SafetyPhotoEntity = "INSPECTION" | "DEFECT" | "HANDOVER" | "SCAFFOLD";

export const safetyPhotoSchema = z.object({
  entityType: z.enum(["INSPECTION", "DEFECT", "HANDOVER", "SCAFFOLD"]),
  entityId: z.string().min(1),
  url: z.string().min(1),
  caption: z.string().trim().optional(),
});
export type SafetyPhotoInput = z.infer<typeof safetyPhotoSchema>;

export async function addSafetyPhoto(actor: ActorContext, input: SafetyPhotoInput) {
  if (!hasPermission(actor, PERMISSIONS.SAFETY_VIEW)) {
    throw new AuthorizationError(PERMISSIONS.SAFETY_VIEW);
  }
  const tenantId = actor.tenantId!;
  const parsed = safetyPhotoSchema.parse(input);
  const db = forTenant(tenantId);
  return db.safetyPhoto.create({
    data: {
      tenantId,
      entityType: parsed.entityType,
      entityId: parsed.entityId,
      url: parsed.url,
      caption: parsed.caption || null,
      uploadedByUserId: actor.userId,
    },
  });
}

export async function listSafetyPhotos(
  actor: ActorContext,
  entityType: SafetyPhotoEntity,
  entityId: string,
) {
  const db = forTenant(actor.tenantId!);
  return db.safetyPhoto.findMany({
    where: { entityType, entityId },
    orderBy: { createdAt: "desc" },
  });
}
