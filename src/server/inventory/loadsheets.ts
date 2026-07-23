/**
 * Digital load sheets. Built from a job's reserved materials, assigned to a
 * vehicle/driver, loaded out, then returned — with returns, damage and missing
 * items flowing straight back into inventory via the movement ledger.
 */

import { z } from "zod";
import { LoadSheetStatus } from "@prisma/client";
import { forTenant, prisma } from "@/server/db/client";
import { authorize, type ActorContext } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { recordAudit } from "@/server/audit/log";
import { addTimelineEvent } from "@/server/jobs/timeline";
import { applyMovement } from "./inventory";
import { nextReference } from "@/server/commercial/references";

/** Create a load sheet from a job's reserved materials. */
export async function createLoadSheet(
  actor: ActorContext,
  jobId: string,
  opts: { vehicleId?: string; driverEmployeeId?: string; supervisorEmployeeId?: string } = {},
) {
  authorize(actor, PERMISSIONS.YARD_MANAGE);
  const tenantId = actor.tenantId!;
  const job = await prisma.job.findFirst({ where: { id: jobId, tenantId } });
  if (!job) throw new Error("Job not found");

  const materials = await prisma.jobMaterial.findMany({
    where: { jobId, tenantId, stockItemId: { not: null }, reservedQuantity: { gt: 0 } },
  });
  if (materials.length === 0) throw new Error("No reserved materials to load. Reserve materials first.");

  const reference = await nextReference(tenantId, "LOADSHEET");
  const sheet = await prisma.$transaction(async (tx) => {
    const ls = await tx.loadSheet.create({
      data: {
        tenantId, jobId, reference,
        vehicleId: opts.vehicleId || null,
        driverEmployeeId: opts.driverEmployeeId || null,
        supervisorEmployeeId: opts.supervisorEmployeeId || job.supervisorEmployeeId || null,
        loadedByUserId: actor.userId,
        status: LoadSheetStatus.DRAFT,
      },
    });
    for (const m of materials) {
      await tx.loadSheetLine.create({
        data: { tenantId, loadSheetId: ls.id, stockItemId: m.stockItemId!, quantity: Number(m.reservedQuantity) },
      });
    }
    return ls;
  });

  await recordAudit({ action: "loadsheet.created", tenantId, actorId: actor.userId, targetType: "LOADSHEET", targetId: sheet.id });
  return sheet;
}

/** Mark a load sheet loaded (materials physically leave the yard). */
export async function markLoaded(actor: ActorContext, loadSheetId: string) {
  authorize(actor, PERMISSIONS.YARD_MANAGE);
  const tenantId = actor.tenantId!;
  const sheet = await prisma.loadSheet.findFirst({ where: { id: loadSheetId, tenantId }, include: { lines: true } });
  if (!sheet) throw new Error("Load sheet not found");

  await prisma.$transaction(async (tx) => {
    for (const line of sheet.lines) {
      await applyMovement(tx, { tenantId, stockItemId: line.stockItemId, type: "LOAD", quantity: Number(line.quantity), jobId: sheet.jobId, loadSheetId: sheet.id, actorUserId: actor.userId });
    }
    await tx.loadSheet.update({ where: { id: sheet.id }, data: { status: LoadSheetStatus.ON_SITE, loadTime: new Date() } });
    await addTimelineEvent(tx, { tenantId, jobId: sheet.jobId, type: "materials_loaded", message: `Load sheet ${sheet.reference} loaded (${sheet.lines.length} line(s)).`, actorUserId: actor.userId });
  });
  await recordAudit({ action: "loadsheet.loaded", tenantId, actorId: actor.userId, targetType: "LOADSHEET", targetId: sheet.id });
}

export const returnLineSchema = z.object({
  lineId: z.string(),
  returnedQuantity: z.number().nonnegative().default(0),
  damagedQuantity: z.number().nonnegative().default(0),
  missingQuantity: z.number().nonnegative().default(0),
});
export type ReturnLineInput = z.input<typeof returnLineSchema>;

/** Return a load sheet: good stock re-available, damaged quarantined, missing
 * written off — all via the ledger, and job materials updated. */
export async function returnLoadSheet(
  actor: ActorContext,
  loadSheetId: string,
  returns: ReturnLineInput[],
) {
  authorize(actor, PERMISSIONS.YARD_MANAGE);
  const tenantId = actor.tenantId!;
  const sheet = await prisma.loadSheet.findFirst({ where: { id: loadSheetId, tenantId }, include: { lines: true } });
  if (!sheet) throw new Error("Load sheet not found");
  const parsed = returns.map((r) => returnLineSchema.parse(r));

  let totalMissing = 0;
  let totalDamaged = 0;
  await prisma.$transaction(async (tx) => {
    for (const r of parsed) {
      const line = sheet.lines.find((l) => l.id === r.lineId);
      if (!line) continue;
      if (r.returnedQuantity > 0) {
        await applyMovement(tx, { tenantId, stockItemId: line.stockItemId, type: "RETURN", quantity: r.returnedQuantity, jobId: sheet.jobId, loadSheetId: sheet.id, actorUserId: actor.userId });
      }
      if (r.damagedQuantity > 0) {
        await applyMovement(tx, { tenantId, stockItemId: line.stockItemId, type: "DAMAGE", quantity: r.damagedQuantity, jobId: sheet.jobId, loadSheetId: sheet.id, reason: "Returned damaged", actorUserId: actor.userId });
        totalDamaged += r.damagedQuantity;
      }
      if (r.missingQuantity > 0) {
        await applyMovement(tx, { tenantId, stockItemId: line.stockItemId, type: "WRITE_OFF", quantity: r.missingQuantity, jobId: sheet.jobId, loadSheetId: sheet.id, reason: "Missing on return", actorUserId: actor.userId });
        totalMissing += r.missingQuantity;
      }
      await tx.loadSheetLine.update({
        where: { id: line.id },
        data: {
          returnedQuantity: r.returnedQuantity,
          damagedQuantity: r.damagedQuantity,
          missingQuantity: r.missingQuantity,
        },
      });
      // Reduce the job's outstanding reservation for this stock item.
      const settled = r.returnedQuantity + r.damagedQuantity + r.missingQuantity;
      if (settled > 0) {
        const jm = await tx.jobMaterial.findFirst({ where: { jobId: sheet.jobId, tenantId, stockItemId: line.stockItemId } });
        if (jm) {
          const newReserved = Math.max(0, Number(jm.reservedQuantity) - settled);
          await tx.jobMaterial.update({ where: { id: jm.id }, data: { reservedQuantity: newReserved, allocated: false } });
        }
      }
    }

    const allSettled = sheet.lines.every((l) => {
      const r = parsed.find((x) => x.lineId === l.id);
      const settled = (r?.returnedQuantity ?? 0) + (r?.damagedQuantity ?? 0) + (r?.missingQuantity ?? 0);
      return settled >= Number(l.quantity) - 1e-9;
    });
    await tx.loadSheet.update({
      where: { id: sheet.id },
      data: { status: allSettled ? LoadSheetStatus.RETURNED : LoadSheetStatus.PARTIALLY_RETURNED, returnTime: new Date() },
    });
    await addTimelineEvent(tx, {
      tenantId, jobId: sheet.jobId, type: "materials_returned",
      message: `Load sheet ${sheet.reference} returned.${totalDamaged ? ` ${totalDamaged} damaged.` : ""}${totalMissing ? ` ${totalMissing} missing.` : ""}`,
      actorUserId: actor.userId,
    });
    if (totalMissing > 0) {
      await tx.task.create({ data: { tenantId, title: `Missing materials on load sheet ${sheet.reference}`, entityType: "JOB", entityId: sheet.jobId, createdByUserId: actor.userId } });
    }
  });

  await recordAudit({ action: "loadsheet.returned", tenantId, actorId: actor.userId, targetType: "LOADSHEET", targetId: sheet.id, metadata: { damaged: totalDamaged, missing: totalMissing } });
  return { damaged: totalDamaged, missing: totalMissing };
}

export async function listLoadSheets(actor: ActorContext) {
  authorize(actor, PERMISSIONS.JOB_VIEW);
  const db = forTenant(actor.tenantId!);
  return db.loadSheet.findMany({
    orderBy: { createdAt: "desc" },
    include: { job: { select: { reference: true, customer: { select: { name: true } } } }, _count: { select: { lines: true } } },
  });
}

export async function getLoadSheet(actor: ActorContext, id: string) {
  authorize(actor, PERMISSIONS.JOB_VIEW);
  const db = forTenant(actor.tenantId!);
  return db.loadSheet.findUnique({
    where: { id },
    include: {
      job: { select: { id: true, reference: true, customer: { select: { name: true } } } },
      lines: { include: { stockItem: { select: { name: true, reference: true, unit: true } } } },
    },
  });
}
