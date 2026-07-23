/**
 * Live job profitability. Combines the quoted/estimated figures (expected) with
 * real recorded data — attendance hours, fuel, and material damage/loss —
 * (actual) to produce profit, margin and variance.
 */

import { forTenant } from "@/server/db/client";
import { authorize, type ActorContext } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { workedMinutes } from "@/server/attendance/attendance";
import type { EstimateBreakdown } from "@/server/estimator/pricing";

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export interface JobProfit {
  revenue: number;
  expectedCost: number;
  labourCost: number;
  fuelCost: number;
  materialCost: number; // damage + loss recorded against the job
  actualCost: number;
  expectedProfit: number;
  actualProfit: number;
  margin: number; // 0..1 on actual
  variance: number; // actualCost - expectedCost (positive = over budget)
}

export async function computeJobProfit(actor: ActorContext, jobId: string): Promise<JobProfit> {
  authorize(actor, PERMISSIONS.FINANCE_VIEW);
  const tenantId = actor.tenantId!;
  const db = forTenant(tenantId);

  const job = await db.job.findUnique({
    where: { id: jobId },
    include: {
      estimate: true,
      attendance: { include: { employee: true, breaks: true } },
      fuelLogs: true,
      loadSheets: { include: { lines: { include: { stockItem: true } } } },
    },
  });
  if (!job) throw new Error("Job not found");

  // Revenue: prefer the estimate's net selling price; fall back to contract value.
  const breakdown = job.estimate?.breakdown as unknown as EstimateBreakdown | undefined;
  const revenue = job.estimate ? Number(job.estimate.sellingPrice) : Number(job.contractValue);
  const expectedCost = job.estimate ? Number(job.estimate.estimatedCost) : (breakdown?.estimatedCost ?? 0);

  // Labour: net worked hours × hourly rate.
  let labourCost = 0;
  for (const rec of job.attendance) {
    const mins = workedMinutes(rec);
    const rate = rec.employee.hourlyRate ? Number(rec.employee.hourlyRate) : 0;
    labourCost += (mins / 60) * rate;
  }
  labourCost = round2(labourCost);

  // Fuel logged against the job.
  const fuelCost = round2(job.fuelLogs.reduce((s, f) => s + Number(f.cost), 0));

  // Material cost = replacement value of damaged/missing stock on returns.
  let materialCost = 0;
  for (const ls of job.loadSheets) {
    for (const line of ls.lines) {
      const lost = Number(line.damagedQuantity) + Number(line.missingQuantity);
      const unit = line.stockItem.replacementCost ? Number(line.stockItem.replacementCost) : 0;
      materialCost += lost * unit;
    }
  }
  materialCost = round2(materialCost);

  const actualCost = round2(labourCost + fuelCost + materialCost);
  const expectedProfit = round2(revenue - expectedCost);
  const actualProfit = round2(revenue - actualCost);
  const margin = revenue > 0 ? round2((actualProfit / revenue) * 1000) / 1000 : 0;
  const variance = round2(actualCost - expectedCost);

  return { revenue, expectedCost, labourCost, fuelCost, materialCost, actualCost, expectedProfit, actualProfit, margin, variance };
}
