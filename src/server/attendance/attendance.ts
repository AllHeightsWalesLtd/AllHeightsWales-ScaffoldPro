/**
 * Attendance: GPS clock in/out, breaks, manual corrections (audited), history,
 * and payroll-export-ready aggregation.
 *
 * Workers may clock themselves in/out (SELF_SERVICE); supervisors/office may
 * record and correct attendance for any employee (JOB_MANAGE).
 */

import { z } from "zod";
import { AttendanceStatus } from "@prisma/client";
import { forTenant } from "@/server/db/client";
import {
  hasPermission,
  hasAnyPermission,
  type ActorContext,
  AuthorizationError,
} from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { recordAudit } from "@/server/audit/log";
import { addTimelineEvent } from "@/server/jobs/timeline";

export const clockInSchema = z.object({
  employeeId: z.string().min(1),
  jobId: z.string().optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
});
export type ClockInInput = z.infer<typeof clockInSchema>;

/** Ensure the actor may act for this employee. */
async function assertMayActFor(actor: ActorContext, employeeId: string) {
  if (hasPermission(actor, PERMISSIONS.JOB_MANAGE)) return; // manager: any employee
  if (!hasPermission(actor, PERMISSIONS.SELF_SERVICE)) {
    throw new AuthorizationError(PERMISSIONS.SELF_SERVICE);
  }
  // Self-service workers may only act for their own linked employee record.
  const db = forTenant(actor.tenantId!);
  const emp = await db.employee.findUnique({ where: { id: employeeId } });
  if (!emp || emp.userId !== actor.userId) {
    throw new AuthorizationError(PERMISSIONS.JOB_MANAGE);
  }
}

export async function clockIn(actor: ActorContext, input: ClockInInput) {
  if (!hasAnyPermission(actor, [PERMISSIONS.SELF_SERVICE, PERMISSIONS.JOB_MANAGE])) {
    throw new AuthorizationError(PERMISSIONS.SELF_SERVICE);
  }
  const parsed = clockInSchema.parse(input);
  await assertMayActFor(actor, parsed.employeeId);
  const tenantId = actor.tenantId!;
  const db = forTenant(tenantId);

  const open = await db.attendanceRecord.findFirst({
    where: { employeeId: parsed.employeeId, status: { not: AttendanceStatus.CLOCKED_OUT } },
  });
  if (open) throw new Error("This worker is already clocked in.");

  const record = await db.attendanceRecord.create({
    data: {
      tenantId,
      employeeId: parsed.employeeId,
      jobId: parsed.jobId || null,
      clockInAt: new Date(),
      clockInLat: parsed.lat ?? null,
      clockInLng: parsed.lng ?? null,
      status: AttendanceStatus.CLOCKED_IN,
    },
  });
  if (parsed.jobId) {
    const emp = await db.employee.findUnique({ where: { id: parsed.employeeId } });
    await addTimelineEvent(db, {
      tenantId,
      jobId: parsed.jobId,
      type: "clock_in",
      message: `${emp ? `${emp.firstName} ${emp.lastName}` : "Worker"} clocked in.`,
      actorUserId: actor.userId,
    });
  }
  await recordAudit({
    action: "attendance.clock_in",
    tenantId,
    actorId: actor.userId,
    targetType: "EMPLOYEE",
    targetId: parsed.employeeId,
    metadata: { recordId: record.id },
  });
  return record;
}

export async function clockOut(
  actor: ActorContext,
  recordId: string,
  meta: { lat?: number; lng?: number } = {},
) {
  const tenantId = actor.tenantId!;
  const db = forTenant(tenantId);
  const record = await db.attendanceRecord.findUnique({ where: { id: recordId } });
  if (!record) throw new Error("Attendance record not found");
  await assertMayActFor(actor, record.employeeId);
  if (record.status === AttendanceStatus.CLOCKED_OUT) {
    throw new Error("Already clocked out.");
  }

  // Close any open break.
  await db.breakPeriod.updateMany({
    where: { attendanceId: recordId, endAt: null },
    data: { endAt: new Date() },
  });

  const updated = await db.attendanceRecord.update({
    where: { id: recordId },
    data: {
      clockOutAt: new Date(),
      clockOutLat: meta.lat ?? null,
      clockOutLng: meta.lng ?? null,
      status: AttendanceStatus.CLOCKED_OUT,
    },
  });
  if (record.jobId) {
    await addTimelineEvent(db, {
      tenantId,
      jobId: record.jobId,
      type: "clock_out",
      message: "A worker clocked out.",
      actorUserId: actor.userId,
    });
  }
  await recordAudit({
    action: "attendance.clock_out",
    tenantId,
    actorId: actor.userId,
    targetType: "EMPLOYEE",
    targetId: record.employeeId,
  });
  return updated;
}

export async function startBreak(actor: ActorContext, recordId: string) {
  const tenantId = actor.tenantId!;
  const db = forTenant(tenantId);
  const record = await db.attendanceRecord.findUnique({ where: { id: recordId } });
  if (!record) throw new Error("Attendance record not found");
  await assertMayActFor(actor, record.employeeId);
  if (record.status !== AttendanceStatus.CLOCKED_IN) {
    throw new Error("Can only start a break while clocked in.");
  }
  await db.breakPeriod.create({
    data: { tenantId, attendanceId: recordId, startAt: new Date() },
  });
  return db.attendanceRecord.update({
    where: { id: recordId },
    data: { status: AttendanceStatus.ON_BREAK },
  });
}

export async function endBreak(actor: ActorContext, recordId: string) {
  const tenantId = actor.tenantId!;
  const db = forTenant(tenantId);
  const record = await db.attendanceRecord.findUnique({ where: { id: recordId } });
  if (!record) throw new Error("Attendance record not found");
  await assertMayActFor(actor, record.employeeId);
  await db.breakPeriod.updateMany({
    where: { attendanceId: recordId, endAt: null },
    data: { endAt: new Date() },
  });
  return db.attendanceRecord.update({
    where: { id: recordId },
    data: { status: AttendanceStatus.CLOCKED_IN },
  });
}

export const correctionSchema = z.object({
  clockInAt: z.coerce.date(),
  clockOutAt: z.coerce.date().optional(),
  note: z.string().trim().min(1, "A reason is required for corrections"),
});

/** Manual correction — managers only, always audited. */
export async function correctAttendance(
  actor: ActorContext,
  recordId: string,
  input: z.infer<typeof correctionSchema>,
) {
  if (!hasPermission(actor, PERMISSIONS.JOB_MANAGE)) {
    throw new AuthorizationError(PERMISSIONS.JOB_MANAGE);
  }
  const parsed = correctionSchema.parse(input);
  const tenantId = actor.tenantId!;
  const db = forTenant(tenantId);
  const before = await db.attendanceRecord.findUnique({ where: { id: recordId } });
  if (!before) throw new Error("Attendance record not found");

  const updated = await db.attendanceRecord.update({
    where: { id: recordId },
    data: {
      clockInAt: parsed.clockInAt,
      clockOutAt: parsed.clockOutAt ?? before.clockOutAt,
      status: parsed.clockOutAt ? AttendanceStatus.CLOCKED_OUT : before.status,
      manualCorrection: true,
      correctedByUserId: actor.userId,
      note: parsed.note,
    },
  });
  await recordAudit({
    action: "attendance.corrected",
    tenantId,
    actorId: actor.userId,
    targetType: "EMPLOYEE",
    targetId: before.employeeId,
    metadata: {
      recordId,
      before: { clockInAt: before.clockInAt, clockOutAt: before.clockOutAt },
      after: { clockInAt: parsed.clockInAt, clockOutAt: parsed.clockOutAt ?? before.clockOutAt },
      reason: parsed.note,
    },
  });
  return updated;
}

/** Net worked minutes for a record (gross minus completed breaks). */
export function workedMinutes(record: {
  clockInAt: Date;
  clockOutAt: Date | null;
  breaks: { startAt: Date; endAt: Date | null }[];
}): number {
  if (!record.clockOutAt) return 0;
  const gross = (record.clockOutAt.getTime() - record.clockInAt.getTime()) / 60000;
  const breakMins = record.breaks.reduce((sum, b) => {
    if (!b.endAt) return sum;
    return sum + (b.endAt.getTime() - b.startAt.getTime()) / 60000;
  }, 0);
  return Math.max(0, Math.round(gross - breakMins));
}

export async function listAttendance(
  actor: ActorContext,
  filter: { employeeId?: string; jobId?: string; from?: Date; to?: Date } = {},
) {
  if (!hasAnyPermission(actor, [PERMISSIONS.WORKFORCE_VIEW, PERMISSIONS.JOB_VIEW, PERMISSIONS.SELF_SERVICE])) {
    throw new AuthorizationError(PERMISSIONS.WORKFORCE_VIEW);
  }
  const db = forTenant(actor.tenantId!);
  return db.attendanceRecord.findMany({
    where: {
      ...(filter.employeeId ? { employeeId: filter.employeeId } : {}),
      ...(filter.jobId ? { jobId: filter.jobId } : {}),
      ...(filter.from || filter.to
        ? { clockInAt: { ...(filter.from ? { gte: filter.from } : {}), ...(filter.to ? { lte: filter.to } : {}) } }
        : {}),
    },
    orderBy: { clockInAt: "desc" },
    include: { employee: true, breaks: true },
  });
}

/** Payroll export: net hours per employee over a period. */
export async function payrollExport(
  actor: ActorContext,
  from: Date,
  to: Date,
) {
  if (!hasAnyPermission(actor, [PERMISSIONS.FINANCE_VIEW, PERMISSIONS.WORKFORCE_MANAGE])) {
    throw new AuthorizationError(PERMISSIONS.FINANCE_VIEW);
  }
  const db = forTenant(actor.tenantId!);
  const records = await db.attendanceRecord.findMany({
    where: { clockInAt: { gte: from, lte: to }, status: AttendanceStatus.CLOCKED_OUT },
    include: { employee: true, breaks: true },
  });
  const byEmployee = new Map<string, { name: string; reference: string; minutes: number; shifts: number }>();
  for (const r of records) {
    const key = r.employeeId;
    const cur = byEmployee.get(key) ?? {
      name: `${r.employee.firstName} ${r.employee.lastName}`,
      reference: r.employee.reference,
      minutes: 0,
      shifts: 0,
    };
    cur.minutes += workedMinutes(r);
    cur.shifts += 1;
    byEmployee.set(key, cur);
  }
  return Array.from(byEmployee.values()).map((e) => ({
    ...e,
    hours: Math.round((e.minutes / 60) * 100) / 100,
  }));
}
