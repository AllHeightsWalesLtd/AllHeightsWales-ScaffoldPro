/**
 * Job operations: scheduling, status transitions, crew/vehicle/material
 * allocation, progress, and photos. Every status change and key action appends
 * a timeline event so a job reads as a single chronological story.
 */

import { z } from "zod";
import { JobStatus } from "@prisma/client";
import { forTenant } from "@/server/db/client";
import { authorize, type ActorContext } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { recordAudit } from "@/server/audit/log";
import { humanize } from "@/lib/format";
import { addTimelineEvent } from "./timeline";
import {
  employeeBookingConflicts,
  employeeHolidayConflicts,
  vehicleBookingConflicts,
  type Conflict,
} from "@/server/planning/conflicts";
import { reserveForJob, releaseForJob } from "@/server/inventory/reservations";

/** The operational status flow for Phase 3. */
export const JOB_STATUS_FLOW: JobStatus[] = [
  JobStatus.AWAITING_SCHEDULING,
  JobStatus.SCHEDULED,
  JobStatus.IN_PROGRESS,
  JobStatus.PAUSED,
  JobStatus.COMPLETED,
  JobStatus.ON_HIRE,
  JobStatus.DISMANTLE_REQUESTED,
  JobStatus.DISMANTLE_SCHEDULED,
  JobStatus.DISMANTLED,
  JobStatus.CLOSED,
];

// ---------------------------------------------------------------------------
// Status
// ---------------------------------------------------------------------------

export async function setJobStatus(
  actor: ActorContext,
  jobId: string,
  status: JobStatus,
  note?: string,
) {
  authorize(actor, PERMISSIONS.JOB_MANAGE);
  const tenantId = actor.tenantId!;
  const db = forTenant(tenantId);
  const before = await db.job.findUnique({ where: { id: jobId } });
  if (!before) throw new Error("Job not found");

  const job = await db.job.update({ where: { id: jobId }, data: { status } });
  await addTimelineEvent(db, {
    tenantId,
    jobId,
    type: "status_changed",
    message: `Status changed from ${humanize(before.status)} to ${humanize(status)}.${note ? ` ${note}` : ""}`,
    actorUserId: actor.userId,
    metadata: { from: before.status, to: status },
  });
  await recordAudit({
    action: "job.status_changed",
    tenantId,
    actorId: actor.userId,
    targetType: "JOB",
    targetId: jobId,
    metadata: { from: before.status, to: status },
  });

  // Automation: release reserved materials back to stock on dismantle.
  if (status === JobStatus.DISMANTLED && before.status !== JobStatus.DISMANTLED) {
    await releaseForJob(actor, jobId);
  }
  return job;
}

export const scheduleJobSchema = z.object({
  scheduledStart: z.coerce.date(),
  scheduledEnd: z.coerce.date(),
  supervisorEmployeeId: z.string().optional(),
  priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).optional(),
});
export type ScheduleJobInput = z.infer<typeof scheduleJobSchema>;

export async function scheduleJob(
  actor: ActorContext,
  jobId: string,
  input: ScheduleJobInput,
) {
  authorize(actor, PERMISSIONS.JOB_MANAGE);
  const tenantId = actor.tenantId!;
  const parsed = scheduleJobSchema.parse(input);
  const db = forTenant(tenantId);

  const job = await db.job.update({
    where: { id: jobId },
    data: {
      scheduledStart: parsed.scheduledStart,
      scheduledEnd: parsed.scheduledEnd,
      supervisorEmployeeId: parsed.supervisorEmployeeId || null,
      priority: parsed.priority ?? undefined,
      status: JobStatus.SCHEDULED,
    },
  });
  await addTimelineEvent(db, {
    tenantId,
    jobId,
    type: "scheduled",
    message: `Job scheduled ${parsed.scheduledStart.toDateString()} – ${parsed.scheduledEnd.toDateString()}.`,
    actorUserId: actor.userId,
  });
  await recordAudit({
    action: "job.scheduled",
    tenantId,
    actorId: actor.userId,
    targetType: "JOB",
    targetId: jobId,
  });

  // Automation: reserve any stock-linked materials now the job is scheduled.
  await reserveForJob(actor, jobId);
  return job;
}

// ---------------------------------------------------------------------------
// Crew allocation
// ---------------------------------------------------------------------------

export async function allocateCrew(
  actor: ActorContext,
  jobId: string,
  employeeIds: string[],
  range?: { startDate?: Date; endDate?: Date },
): Promise<{ conflicts: Conflict[] }> {
  authorize(actor, PERMISSIONS.JOB_MANAGE);
  const tenantId = actor.tenantId!;
  const db = forTenant(tenantId);
  const job = await db.job.findUnique({ where: { id: jobId } });
  if (!job) throw new Error("Job not found");

  const start = range?.startDate ?? job.scheduledStart ?? new Date();
  const end = range?.endDate ?? job.scheduledEnd ?? start;
  const conflicts: Conflict[] = [];

  for (const employeeId of employeeIds) {
    // Warn (do not block) on double-booking and holiday clashes.
    conflicts.push(...(await employeeBookingConflicts(db, { employeeId, startDate: start, endDate: end, excludeJobId: jobId })));
    conflicts.push(...(await employeeHolidayConflicts(db, { employeeId, startDate: start, endDate: end })));

    const existing = await db.jobAssignment.findFirst({ where: { jobId, employeeId } });
    if (existing) continue;

    const employee = await db.employee.findUnique({ where: { id: employeeId } });
    await db.jobAssignment.create({
      data: { tenantId, jobId, employeeId, startDate: start, endDate: end },
    });
    await addTimelineEvent(db, {
      tenantId,
      jobId,
      type: "crew_allocated",
      message: `${employee ? `${employee.firstName} ${employee.lastName}` : "Worker"} allocated to the job.`,
      actorUserId: actor.userId,
    });
  }

  await recordAudit({
    action: "job.crew_allocated",
    tenantId,
    actorId: actor.userId,
    targetType: "JOB",
    targetId: jobId,
    metadata: { employeeIds, conflicts: conflicts.length },
  });
  return { conflicts };
}

export async function removeAssignment(actor: ActorContext, assignmentId: string) {
  authorize(actor, PERMISSIONS.JOB_MANAGE);
  const db = forTenant(actor.tenantId!);
  const a = await db.jobAssignment.findUnique({ where: { id: assignmentId } });
  if (!a) return;
  await db.jobAssignment.delete({ where: { id: assignmentId } });
  await addTimelineEvent(db, {
    tenantId: actor.tenantId!,
    jobId: a.jobId,
    type: "crew_removed",
    message: "A worker was removed from the job.",
    actorUserId: actor.userId,
  });
}

export async function setSupervisor(
  actor: ActorContext,
  jobId: string,
  supervisorEmployeeId: string | null,
) {
  authorize(actor, PERMISSIONS.JOB_MANAGE);
  const tenantId = actor.tenantId!;
  const db = forTenant(tenantId);
  await db.job.update({ where: { id: jobId }, data: { supervisorEmployeeId } });
  const sup = supervisorEmployeeId
    ? await db.employee.findUnique({ where: { id: supervisorEmployeeId } })
    : null;
  await addTimelineEvent(db, {
    tenantId,
    jobId,
    type: "supervisor_set",
    message: sup ? `${sup.firstName} ${sup.lastName} assigned as supervisor.` : "Supervisor removed.",
    actorUserId: actor.userId,
  });
}

// ---------------------------------------------------------------------------
// Vehicle allocation
// ---------------------------------------------------------------------------

export async function allocateVehicle(
  actor: ActorContext,
  jobId: string,
  vehicleId: string,
  range?: { startDate?: Date; endDate?: Date },
): Promise<{ conflicts: Conflict[] }> {
  authorize(actor, PERMISSIONS.JOB_MANAGE);
  const tenantId = actor.tenantId!;
  const db = forTenant(tenantId);
  const job = await db.job.findUnique({ where: { id: jobId } });
  if (!job) throw new Error("Job not found");

  const start = range?.startDate ?? job.scheduledStart ?? new Date();
  const end = range?.endDate ?? job.scheduledEnd ?? start;

  const conflicts = await vehicleBookingConflicts(db, { vehicleId, startDate: start, endDate: end, excludeJobId: jobId });

  const existing = await db.vehicleAssignment.findFirst({ where: { jobId, vehicleId } });
  if (!existing) {
    const vehicle = await db.vehicle.findUnique({ where: { id: vehicleId } });
    await db.vehicleAssignment.create({
      data: { tenantId, jobId, vehicleId, startDate: start, endDate: end },
    });
    await addTimelineEvent(db, {
      tenantId,
      jobId,
      type: "vehicle_allocated",
      message: `Vehicle ${vehicle?.registration ?? ""} allocated to the job.`,
      actorUserId: actor.userId,
    });
  }
  await recordAudit({
    action: "job.vehicle_allocated",
    tenantId,
    actorId: actor.userId,
    targetType: "JOB",
    targetId: jobId,
    metadata: { vehicleId, conflicts: conflicts.length },
  });
  return { conflicts };
}

// ---------------------------------------------------------------------------
// Materials, progress, photos
// ---------------------------------------------------------------------------

export const materialInputSchema = z.object({
  description: z.string().trim().min(1),
  quantity: z.number().positive().default(1),
  unit: z.string().trim().optional(),
});

export async function addMaterial(
  actor: ActorContext,
  jobId: string,
  input: z.infer<typeof materialInputSchema>,
) {
  authorize(actor, PERMISSIONS.JOB_MANAGE);
  const tenantId = actor.tenantId!;
  const parsed = materialInputSchema.parse(input);
  const db = forTenant(tenantId);
  const material = await db.jobMaterial.create({
    data: {
      tenantId,
      jobId,
      description: parsed.description,
      quantity: parsed.quantity,
      unit: parsed.unit || null,
      allocated: true,
    },
  });
  await addTimelineEvent(db, {
    tenantId,
    jobId,
    type: "material_allocated",
    message: `Material allocated: ${parsed.quantity}${parsed.unit ? ` ${parsed.unit}` : ""} × ${parsed.description}.`,
    actorUserId: actor.userId,
  });
  return material;
}

export async function updateProgress(
  actor: ActorContext,
  jobId: string,
  percent: number,
  note?: string,
) {
  authorize(actor, PERMISSIONS.JOB_MANAGE);
  const tenantId = actor.tenantId!;
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const db = forTenant(tenantId);
  const before = await db.job.findUnique({ where: { id: jobId } });
  if (!before) throw new Error("Job not found");

  // Moving a scheduled job forward puts it in progress.
  const status =
    before.status === JobStatus.SCHEDULED && clamped > 0
      ? JobStatus.IN_PROGRESS
      : before.status;

  const job = await db.job.update({
    where: { id: jobId },
    data: { progressPercent: clamped, status },
  });
  await addTimelineEvent(db, {
    tenantId,
    jobId,
    type: "progress_updated",
    message: `Progress updated to ${clamped}%.${note ? ` ${note}` : ""}`,
    actorUserId: actor.userId,
    metadata: { percent: clamped },
  });
  return job;
}

export async function completeJob(actor: ActorContext, jobId: string, note?: string) {
  const job = await setJobStatus(actor, jobId, JobStatus.COMPLETED, note);
  const db = forTenant(actor.tenantId!);
  await db.job.update({ where: { id: jobId }, data: { progressPercent: 100 } });
  return job;
}

export const photoInputSchema = z.object({
  url: z.string().min(1),
  caption: z.string().trim().optional(),
});

export async function addPhoto(
  actor: ActorContext,
  jobId: string,
  input: z.infer<typeof photoInputSchema>,
) {
  // Supervisors and workers on the job can add photos.
  authorize(actor, PERMISSIONS.SAFETY_VIEW);
  const tenantId = actor.tenantId!;
  const parsed = photoInputSchema.parse(input);
  const db = forTenant(tenantId);
  const photo = await db.jobPhoto.create({
    data: {
      tenantId,
      jobId,
      url: parsed.url,
      caption: parsed.caption || null,
      uploadedByUserId: actor.userId,
    },
  });
  await addTimelineEvent(db, {
    tenantId,
    jobId,
    type: "photo_added",
    message: `Site photo uploaded${parsed.caption ? `: ${parsed.caption}` : ""}.`,
    actorUserId: actor.userId,
  });
  return photo;
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

/**
 * Jobs relevant to the current user as a person (supervisor portal / worker
 * portal): those they supervise or are allocated to. Requires the user to be
 * linked to an Employee record.
 */
export async function myJobs(actor: ActorContext) {
  const db = forTenant(actor.tenantId!);
  const employee = await db.employee.findFirst({ where: { userId: actor.userId } });
  if (!employee) return { employee: null, jobs: [] };
  const jobs = await db.job.findMany({
    where: {
      status: { notIn: ["CLOSED", "CANCELLED"] },
      OR: [
        { supervisorEmployeeId: employee.id },
        { assignments: { some: { employeeId: employee.id } } },
      ],
    },
    include: {
      customer: { select: { name: true } },
      site: { select: { name: true } },
      _count: { select: { assignments: true } },
    },
    orderBy: { scheduledStart: "asc" },
  });
  return { employee, jobs };
}

/** Full job with everything the live job dashboard needs. */
export async function getJobFull(actor: ActorContext, jobId: string) {
  authorize(actor, PERMISSIONS.JOB_VIEW);
  const db = forTenant(actor.tenantId!);
  return db.job.findUnique({
    where: { id: jobId },
    include: {
      customer: true,
      site: true,
      quote: { select: { id: true, reference: true } },
      supervisor: true,
      assignments: { include: { employee: true } },
      vehicleAssignments: { include: { vehicle: true } },
      materials: true,
      photos: { orderBy: { createdAt: "desc" } },
      attendance: { include: { employee: true }, orderBy: { clockInAt: "desc" } },
      timeline: { orderBy: { createdAt: "desc" } },
    },
  });
}
