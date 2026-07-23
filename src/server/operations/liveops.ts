/**
 * Company-wide live operations dashboard — a single real-time snapshot pulling
 * from jobs, attendance, fleet, inventory, safety and sales.
 */

import { forTenant } from "@/server/db/client";
import { authorize, type ActorContext } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";

function startOfToday(): Date { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }
function startOfWeek(): Date {
  const d = startOfToday();
  const day = (d.getDay() + 6) % 7; // Monday-based
  d.setDate(d.getDate() - day);
  return d;
}

export async function liveOperations(actor: ActorContext) {
  authorize(actor, PERMISSIONS.JOB_VIEW);
  const db = forTenant(actor.tenantId!);
  const now = new Date();
  const today = startOfToday();
  const weekStart = startOfWeek();

  const [
    jobsRunning,
    workersOnSite,
    vehiclesOnSiteRows,
    allocatedLines,
    missingAgg,
    equipmentDueBack,
    vehiclesTotal,
    vehiclesAvailable,
    lowStockRows,
    criticalScaffoldDefects,
    openVehicleDefects,
    overdueInspections,
    outstandingQuotes,
    jobsToday,
    jobsThisWeek,
  ] = await Promise.all([
    db.job.count({ where: { status: { in: ["IN_PROGRESS", "ON_HIRE"] } } }),
    db.attendanceRecord.count({ where: { status: { not: "CLOCKED_OUT" } } }),
    db.vehicleAssignment.findMany({ where: { startDate: { lte: now }, endDate: { gte: today } }, select: { vehicleId: true } }),
    db.stockItem.count({ where: { allocatedQuantity: { gt: 0 } } }),
    db.loadSheetLine.aggregate({ _sum: { missingQuantity: true } }),
    db.loadSheet.count({ where: { status: { in: ["ON_SITE", "PARTIALLY_RETURNED"] } } }),
    db.vehicle.count(),
    db.vehicle.count({ where: { available: true } }),
    db.stockItem.findMany({ select: { currentQuantity: true, allocatedQuantity: true, damagedQuantity: true, repairQuantity: true, minimumQuantity: true } }),
    db.defect.count({ where: { severity: "CRITICAL", status: { in: ["OPEN", "IN_PROGRESS"] } } }),
    db.vehicleDefect.count({ where: { status: { not: "RESOLVED" } } }),
    db.inspection.count({ where: { status: "SCHEDULED", scheduledFor: { lt: today } } }),
    db.quote.findMany({ where: { status: { in: ["SENT", "VIEWED", "FOLLOW_UP_DUE"] } }, include: { versions: { select: { version: true, total: true } } } }),
    db.job.findMany({ where: { createdAt: { gte: today } }, include: { estimate: { select: { grossProfit: true } } } }),
    db.job.findMany({ where: { createdAt: { gte: weekStart } }, include: { estimate: { select: { grossProfit: true } } } }),
  ]);

  const vehiclesOnSite = new Set(vehiclesOnSiteRows.map((r) => r.vehicleId)).size;
  const materialsMissing = Number(missingAgg._sum.missingQuantity ?? 0);
  const lowStock = lowStockRows.filter((r) => {
    const avail = Number(r.currentQuantity) - Number(r.allocatedQuantity) - Number(r.damagedQuantity) - Number(r.repairQuantity);
    return Number(r.minimumQuantity) > 0 && avail <= Number(r.minimumQuantity);
  }).length;

  const outstandingQuotesValue = outstandingQuotes.reduce((s, q) => {
    const total = q.versions.slice().sort((a, b) => b.version - a.version)[0]?.total;
    return s + (total ? Number(total) : 0);
  }, 0);

  const profitToday = jobsToday.reduce((s, j) => s + (j.estimate ? Number(j.estimate.grossProfit) : 0), 0);
  const profitThisWeek = jobsThisWeek.reduce((s, j) => s + (j.estimate ? Number(j.estimate.grossProfit) : 0), 0);

  return {
    jobsRunning,
    workersOnSite,
    vehiclesOnSite,
    materialsAllocatedLines: allocatedLines,
    materialsMissing,
    equipmentDueBack,
    fleet: { total: vehiclesTotal, available: vehiclesAvailable },
    lowStock,
    criticalAlerts: criticalScaffoldDefects + openVehicleDefects,
    complianceAlerts: overdueInspections,
    profitToday: Math.round(profitToday * 100) / 100,
    profitThisWeek: Math.round(profitThisWeek * 100) / 100,
    outstandingQuotes: outstandingQuotes.length,
    outstandingQuotesValue: Math.round(outstandingQuotesValue * 100) / 100,
  };
}
