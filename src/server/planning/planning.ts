/**
 * Planning board data + warning aggregation. Provides the scheduled jobs in a
 * date window with their crew/vehicle allocations and any scheduling warnings
 * (double-bookings, holiday clashes, missing supervisor/materials).
 */

import { forTenant } from "@/server/db/client";
import { authorize, type ActorContext } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import {
  employeeBookingConflicts,
  employeeHolidayConflicts,
  vehicleBookingConflicts,
  type Conflict,
} from "./conflicts";

export type PlanningView = "day" | "week" | "month";

/** Compute the [start, end] window for a view anchored on a date. */
export function windowFor(view: PlanningView, anchor = new Date()): { from: Date; to: Date } {
  const from = new Date(anchor);
  from.setHours(0, 0, 0, 0);
  const to = new Date(from);
  if (view === "day") {
    to.setHours(23, 59, 59, 999);
  } else if (view === "week") {
    // Monday-based week.
    const day = (from.getDay() + 6) % 7;
    from.setDate(from.getDate() - day);
    to.setTime(from.getTime());
    to.setDate(from.getDate() + 6);
    to.setHours(23, 59, 59, 999);
  } else {
    from.setDate(1);
    to.setTime(from.getTime());
    to.setMonth(from.getMonth() + 1);
    to.setDate(0);
    to.setHours(23, 59, 59, 999);
  }
  return { from, to };
}

export interface PlannedJob {
  id: string;
  reference: string;
  title: string;
  status: string;
  priority: string;
  scheduledStart: Date | null;
  scheduledEnd: Date | null;
  customerName: string;
  supervisorName: string | null;
  crew: { id: string; name: string }[];
  vehicles: { id: string; registration: string }[];
  warnings: Conflict[];
}

export async function planningData(
  actor: ActorContext,
  view: PlanningView,
  anchor?: Date,
): Promise<{ from: Date; to: Date; jobs: PlannedJob[] }> {
  authorize(actor, PERMISSIONS.JOB_VIEW);
  const db = forTenant(actor.tenantId!);
  const { from, to } = windowFor(view, anchor);

  const jobs = await db.job.findMany({
    where: {
      scheduledStart: { lte: to },
      OR: [{ scheduledEnd: { gte: from } }, { scheduledEnd: null }],
      status: { notIn: ["CLOSED", "CANCELLED"] },
    },
    include: {
      customer: { select: { name: true } },
      supervisor: true,
      assignments: { include: { employee: true } },
      vehicleAssignments: { include: { vehicle: true } },
      materials: { select: { id: true } },
    },
    orderBy: { scheduledStart: "asc" },
  });

  const planned: PlannedJob[] = [];
  for (const job of jobs) {
    const warnings: Conflict[] = [];
    const start = job.scheduledStart ?? from;
    const end = job.scheduledEnd ?? start;

    if (!job.supervisorEmployeeId) {
      warnings.push({ kind: "missing_supervisor", message: "No supervisor assigned.", jobId: job.id });
    }
    if (job.materials.length === 0) {
      warnings.push({ kind: "missing_materials", message: "No materials allocated.", jobId: job.id });
    }
    for (const a of job.assignments) {
      warnings.push(...(await employeeBookingConflicts(db, { employeeId: a.employeeId, startDate: start, endDate: end, excludeJobId: job.id })));
      warnings.push(...(await employeeHolidayConflicts(db, { employeeId: a.employeeId, startDate: start, endDate: end })));
    }
    for (const v of job.vehicleAssignments) {
      warnings.push(...(await vehicleBookingConflicts(db, { vehicleId: v.vehicleId, startDate: start, endDate: end, excludeJobId: job.id })));
    }

    planned.push({
      id: job.id,
      reference: job.reference,
      title: job.title,
      status: job.status,
      priority: job.priority,
      scheduledStart: job.scheduledStart,
      scheduledEnd: job.scheduledEnd,
      customerName: job.customer.name,
      supervisorName: job.supervisor ? `${job.supervisor.firstName} ${job.supervisor.lastName}` : null,
      crew: job.assignments.map((a) => ({ id: a.employeeId, name: `${a.employee.firstName} ${a.employee.lastName}` })),
      vehicles: job.vehicleAssignments.map((v) => ({ id: v.vehicleId, registration: v.vehicle.registration })),
      warnings,
    });
  }

  return { from, to, jobs: planned };
}

/** Unscheduled jobs awaiting a slot on the board. */
export async function unscheduledJobs(actor: ActorContext) {
  authorize(actor, PERMISSIONS.JOB_VIEW);
  const db = forTenant(actor.tenantId!);
  return db.job.findMany({
    where: { status: "AWAITING_SCHEDULING" },
    include: { customer: { select: { name: true } } },
    orderBy: { createdAt: "asc" },
  });
}
