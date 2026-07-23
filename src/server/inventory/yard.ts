/**
 * Digital yard dashboard aggregation: live stock, low-stock, damaged/repair,
 * returns queue, and load-prep queue.
 */

import { forTenant } from "@/server/db/client";
import { authorize, type ActorContext } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { listStock } from "./inventory";

export async function yardDashboard(actor: ActorContext) {
  authorize(actor, PERMISSIONS.JOB_VIEW);
  const db = forTenant(actor.tenantId!);
  const rows = await listStock(actor);

  const [loadPrep, returnsQueue] = await Promise.all([
    db.loadSheet.findMany({
      where: { status: "DRAFT" },
      include: { job: { select: { reference: true } }, _count: { select: { lines: true } } },
      orderBy: { createdAt: "asc" },
    }),
    db.loadSheet.findMany({
      where: { status: { in: ["ON_SITE", "PARTIALLY_RETURNED"] } },
      include: { job: { select: { reference: true } }, _count: { select: { lines: true } } },
      orderBy: { loadTime: "asc" },
    }),
  ]);

  const totalStockValue = rows.reduce((s, r) => s + (r.replacementCost ?? 0) * r.currentQuantity, 0);

  return {
    lineCount: rows.length,
    lowStock: rows.filter((r) => r.lowStock),
    damaged: rows.filter((r) => r.damagedQuantity > 0),
    repair: rows.filter((r) => r.repairQuantity > 0),
    allocatedLines: rows.filter((r) => r.allocatedQuantity > 0).length,
    totalStockValue: Math.round(totalStockValue * 100) / 100,
    loadPrep,
    returnsQueue,
  };
}
