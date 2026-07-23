/**
 * Scheduling conflict detection. Pure query helpers used both when allocating
 * (to warn) and by the planning board (to flag). Two date ranges overlap when
 * startA <= endB and startB <= endA.
 */

import type { TenantClient } from "@/server/db/client";

export interface Conflict {
  kind:
    | "worker_double_booked"
    | "vehicle_double_booked"
    | "worker_holiday"
    | "missing_supervisor"
    | "missing_materials";
  message: string;
  jobId?: string;
}

/** Overlapping job assignments for an employee (excluding one job/assignment). */
export async function employeeBookingConflicts(
  db: TenantClient,
  params: {
    employeeId: string;
    startDate: Date;
    endDate: Date;
    excludeJobId?: string;
    excludeAssignmentId?: string;
  },
): Promise<Conflict[]> {
  const overlaps = await db.jobAssignment.findMany({
    where: {
      employeeId: params.employeeId,
      startDate: { lte: params.endDate },
      endDate: { gte: params.startDate },
      ...(params.excludeJobId ? { jobId: { not: params.excludeJobId } } : {}),
      ...(params.excludeAssignmentId ? { id: { not: params.excludeAssignmentId } } : {}),
    },
    include: { job: { select: { reference: true } }, employee: { select: { firstName: true, lastName: true } } },
  });
  return overlaps.map((o) => ({
    kind: "worker_double_booked" as const,
    jobId: o.jobId,
    message: `${o.employee.firstName} ${o.employee.lastName} is already booked on job ${o.job.reference} in this period.`,
  }));
}

/** Approved holidays/absences overlapping the range. */
export async function employeeHolidayConflicts(
  db: TenantClient,
  params: { employeeId: string; startDate: Date; endDate: Date },
): Promise<Conflict[]> {
  const absences = await db.employeeAbsence.findMany({
    where: {
      employeeId: params.employeeId,
      status: "APPROVED",
      startDate: { lte: params.endDate },
      endDate: { gte: params.startDate },
    },
    include: { employee: { select: { firstName: true, lastName: true } } },
  });
  return absences.map((a) => ({
    kind: "worker_holiday" as const,
    message: `${a.employee.firstName} ${a.employee.lastName} is on ${a.type.toLowerCase()} during this period.`,
  }));
}

/** Overlapping vehicle assignments (excluding one job). */
export async function vehicleBookingConflicts(
  db: TenantClient,
  params: { vehicleId: string; startDate: Date; endDate: Date; excludeJobId?: string },
): Promise<Conflict[]> {
  const overlaps = await db.vehicleAssignment.findMany({
    where: {
      vehicleId: params.vehicleId,
      startDate: { lte: params.endDate },
      endDate: { gte: params.startDate },
      ...(params.excludeJobId ? { jobId: { not: params.excludeJobId } } : {}),
    },
    include: { job: { select: { reference: true } }, vehicle: { select: { registration: true } } },
  });
  return overlaps.map((o) => ({
    kind: "vehicle_double_booked" as const,
    jobId: o.jobId,
    message: `Vehicle ${o.vehicle.registration} is already booked on job ${o.job.reference} in this period.`,
  }));
}
