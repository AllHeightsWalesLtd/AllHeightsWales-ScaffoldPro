/**
 * Material reservations — the bridge between Jobs and Inventory.
 *
 *  - reserveForJob:  when a job is scheduled, reserve its linked materials
 *                    (available → allocated). Under-stock creates a shortage
 *                    task for the yard rather than failing.
 *  - releaseForJob:  when a scaffold is dismantled/job closed, release them.
 */

import { z } from "zod";
import { forTenant, prisma } from "@/server/db/client";
import { authorize, type ActorContext } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { recordAudit } from "@/server/audit/log";
import { addTimelineEvent } from "@/server/jobs/timeline";
import { applyMovement, availableOf } from "./inventory";

export const jobStockInputSchema = z.object({
  stockItemId: z.string().min(1),
  quantity: z.number().positive(),
});

/** Add a stock-linked material requirement to a job. */
export async function addJobStockMaterial(
  actor: ActorContext,
  jobId: string,
  input: z.infer<typeof jobStockInputSchema>,
) {
  authorize(actor, PERMISSIONS.JOB_MANAGE);
  const tenantId = actor.tenantId!;
  const parsed = jobStockInputSchema.parse(input);
  const db = forTenant(tenantId);
  const item = await db.stockItem.findUnique({ where: { id: parsed.stockItemId } });
  if (!item) throw new Error("Stock item not found");
  return db.jobMaterial.create({
    data: {
      tenantId, jobId,
      stockItemId: parsed.stockItemId,
      description: item.name,
      quantity: parsed.quantity,
      unit: item.unit,
      allocated: false,
    },
  });
}

export interface Shortage {
  stockItemId: string;
  name: string;
  shortBy: number;
}

/** Reserve all stock-linked, not-yet-reserved materials for a job. */
export async function reserveForJob(actor: ActorContext, jobId: string) {
  authorize(actor, PERMISSIONS.JOB_MANAGE);
  const tenantId = actor.tenantId!;
  const materials = await prisma.jobMaterial.findMany({
    where: { jobId, tenantId, stockItemId: { not: null } },
    include: { stockItem: true },
  });

  const shortages: Shortage[] = [];
  let reservedCount = 0;

  await prisma.$transaction(async (tx) => {
    for (const m of materials) {
      if (!m.stockItem) continue;
      const need = Number(m.quantity) - Number(m.reservedQuantity);
      if (need <= 0) continue;
      const item = await tx.stockItem.findUnique({ where: { id: m.stockItemId! } });
      if (!item) continue;
      const avail = availableOf({
        currentQuantity: Number(item.currentQuantity),
        allocatedQuantity: Number(item.allocatedQuantity),
        damagedQuantity: Number(item.damagedQuantity),
        repairQuantity: Number(item.repairQuantity),
      });
      const take = Math.min(need, avail);
      if (take > 0) {
        await applyMovement(tx, { tenantId, stockItemId: m.stockItemId!, type: "RESERVE", quantity: take, jobId, reason: "Job reservation", actorUserId: actor.userId });
        const newReserved = Number(m.reservedQuantity) + take;
        await tx.jobMaterial.update({
          where: { id: m.id },
          data: { reservedQuantity: newReserved, allocated: newReserved >= Number(m.quantity) },
        });
        reservedCount += 1;
      }
      if (take < need) {
        shortages.push({ stockItemId: m.stockItemId!, name: m.stockItem.name, shortBy: Math.round((need - take) * 100) / 100 });
      }
    }

    if (reservedCount > 0) {
      await addTimelineEvent(tx, { tenantId, jobId, type: "materials_reserved", message: `${reservedCount} material line(s) reserved from stock.`, actorUserId: actor.userId });
    }
    // Notify the yard about shortages via a task (in-app notification).
    for (const s of shortages) {
      await tx.task.create({
        data: { tenantId, title: `Stock shortage: ${s.shortBy} × ${s.name} for job`, entityType: "JOB", entityId: jobId, createdByUserId: actor.userId },
      });
    }
  });

  await recordAudit({ action: "materials.reserved", tenantId, actorId: actor.userId, targetType: "JOB", targetId: jobId, metadata: { reservedCount, shortages: shortages.length } });
  return { reservedCount, shortages };
}

/** Release all reserved materials for a job (dismantle / close). */
export async function releaseForJob(actor: ActorContext, jobId: string) {
  authorize(actor, PERMISSIONS.JOB_MANAGE);
  const tenantId = actor.tenantId!;
  const materials = await prisma.jobMaterial.findMany({
    where: { jobId, tenantId, reservedQuantity: { gt: 0 } },
  });
  let releasedCount = 0;
  await prisma.$transaction(async (tx) => {
    for (const m of materials) {
      if (!m.stockItemId) continue;
      await applyMovement(tx, { tenantId, stockItemId: m.stockItemId, type: "RELEASE", quantity: Number(m.reservedQuantity), jobId, reason: "Released on dismantle", actorUserId: actor.userId });
      await tx.jobMaterial.update({ where: { id: m.id }, data: { reservedQuantity: 0, allocated: false } });
      releasedCount += 1;
    }
    if (releasedCount > 0) {
      await addTimelineEvent(tx, { tenantId, jobId, type: "materials_released", message: `${releasedCount} material line(s) released back to stock.`, actorUserId: actor.userId });
    }
  });
  await recordAudit({ action: "materials.released", tenantId, actorId: actor.userId, targetType: "JOB", targetId: jobId, metadata: { releasedCount } });
  return { releasedCount };
}
