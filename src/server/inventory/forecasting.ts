/**
 * Material forecasting. A deterministic, explainable projection of stock needs
 * from upcoming scheduled jobs vs current availability — flagging shortages,
 * surplus, idle stock and recommended purchases.
 *
 * This is the operational-intelligence engine; a future phase can layer an LLM
 * on top, but recommendations always require human review before ordering.
 */

import { forTenant } from "@/server/db/client";
import { authorize, type ActorContext } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { availableOf } from "./inventory";

export interface ForecastLine {
  stockItemId: string;
  reference: string;
  name: string;
  available: number;
  requiredUpcoming: number;
  projectedShortfall: number; // >0 means buy this many
  idle: boolean;
  minimumQuantity: number;
  replacementCost: number | null;
  recommendedPurchase: number;
  estimatedPurchaseCost: number | null;
}

export async function materialForecast(actor: ActorContext, horizonDays = 30): Promise<ForecastLine[]> {
  authorize(actor, PERMISSIONS.JOB_VIEW);
  const tenantId = actor.tenantId!;
  const db = forTenant(tenantId);
  const horizon = new Date(Date.now() + horizonDays * 86400_000);

  const items = await db.stockItem.findMany();

  // Sum required quantities per stock item across upcoming scheduled jobs.
  const upcoming = await db.jobMaterial.findMany({
    where: {
      stockItemId: { not: null },
      job: { status: { in: ["SCHEDULED", "AWAITING_SCHEDULING"] }, scheduledStart: { lte: horizon } },
    },
    select: { stockItemId: true, quantity: true, reservedQuantity: true },
  });
  const requiredByItem = new Map<string, number>();
  for (const m of upcoming) {
    if (!m.stockItemId) continue;
    // Outstanding requirement not yet reserved.
    const need = Math.max(0, Number(m.quantity) - Number(m.reservedQuantity));
    requiredByItem.set(m.stockItemId, (requiredByItem.get(m.stockItemId) ?? 0) + need);
  }

  return items.map((i) => {
    const available = availableOf({
      currentQuantity: Number(i.currentQuantity),
      allocatedQuantity: Number(i.allocatedQuantity),
      damagedQuantity: Number(i.damagedQuantity),
      repairQuantity: Number(i.repairQuantity),
    });
    const requiredUpcoming = Math.round((requiredByItem.get(i.id) ?? 0) * 100) / 100;
    const minimum = Number(i.minimumQuantity);
    // Keep the minimum buffer stocked after meeting upcoming demand.
    const projectedShortfall = Math.max(0, Math.round((requiredUpcoming + minimum - available) * 100) / 100);
    const replacementCost = i.replacementCost == null ? null : Number(i.replacementCost);
    const idle = requiredUpcoming === 0 && Number(i.allocatedQuantity) === 0 && available > 0;
    return {
      stockItemId: i.id,
      reference: i.reference,
      name: i.name,
      available,
      requiredUpcoming,
      projectedShortfall,
      idle,
      minimumQuantity: minimum,
      replacementCost,
      recommendedPurchase: projectedShortfall,
      estimatedPurchaseCost: replacementCost != null ? Math.round(projectedShortfall * replacementCost * 100) / 100 : null,
    };
  });
}

export async function forecastSummary(actor: ActorContext) {
  const lines = await materialForecast(actor);
  const shortages = lines.filter((l) => l.projectedShortfall > 0);
  const idle = lines.filter((l) => l.idle);
  const estimatedSpend = shortages.reduce((s, l) => s + (l.estimatedPurchaseCost ?? 0), 0);
  return { shortages, idle, estimatedSpend: Math.round(estimatedSpend * 100) / 100, lineCount: lines.length };
}
