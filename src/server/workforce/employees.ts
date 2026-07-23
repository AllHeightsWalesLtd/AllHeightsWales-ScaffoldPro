/**
 * Workforce service: employees, qualifications (CISRS/CSCS/training), holidays
 * and absences. Includes qualification-expiry reporting for the dashboard and
 * planning warnings.
 */

import { z } from "zod";
import {
  EmploymentStatus,
  QualificationType,
  AbsenceType,
  AbsenceStatus,
} from "@prisma/client";
import { forTenant } from "@/server/db/client";
import { authorize, type ActorContext } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { recordAudit } from "@/server/audit/log";
import { nextReference } from "@/server/commercial/references";

export const employeeInputSchema = z.object({
  firstName: z.string().trim().min(1, "First name is required"),
  lastName: z.string().trim().min(1, "Last name is required"),
  jobRole: z.string().trim().min(1, "Role is required"),
  employmentStatus: z.nativeEnum(EmploymentStatus).default(EmploymentStatus.ACTIVE),
  hourlyRate: z.number().nonnegative().optional(),
  email: z.string().trim().email().optional().or(z.literal("")),
  phone: z.string().trim().optional(),
  emergencyContactName: z.string().trim().optional(),
  emergencyContactPhone: z.string().trim().optional(),
  userId: z.string().optional(),
});
export type EmployeeInput = z.input<typeof employeeInputSchema>;

export async function createEmployee(actor: ActorContext, input: EmployeeInput) {
  authorize(actor, PERMISSIONS.WORKFORCE_MANAGE);
  const tenantId = actor.tenantId!;
  const parsed = employeeInputSchema.parse(input);
  const reference = await nextReference(tenantId, "EMPLOYEE");
  const db = forTenant(tenantId);
  const employee = await db.employee.create({
    data: {
      tenantId,
      reference,
      firstName: parsed.firstName,
      lastName: parsed.lastName,
      jobRole: parsed.jobRole,
      employmentStatus: parsed.employmentStatus,
      hourlyRate: parsed.hourlyRate ?? null,
      email: parsed.email || null,
      phone: parsed.phone || null,
      emergencyContactName: parsed.emergencyContactName || null,
      emergencyContactPhone: parsed.emergencyContactPhone || null,
      userId: parsed.userId || null,
    },
  });
  await recordAudit({
    action: "employee.created",
    tenantId,
    actorId: actor.userId,
    targetType: "EMPLOYEE",
    targetId: employee.id,
  });
  return employee;
}

export async function listEmployees(actor: ActorContext) {
  authorize(actor, PERMISSIONS.WORKFORCE_VIEW);
  const db = forTenant(actor.tenantId!);
  return db.employee.findMany({
    orderBy: { lastName: "asc" },
    include: {
      qualifications: true,
      _count: { select: { assignments: true } },
    },
  });
}

export async function getEmployee(actor: ActorContext, id: string) {
  authorize(actor, PERMISSIONS.WORKFORCE_VIEW);
  const db = forTenant(actor.tenantId!);
  return db.employee.findUnique({
    where: { id },
    include: {
      qualifications: { orderBy: { expiresAt: "asc" } },
      absences: { orderBy: { startDate: "desc" } },
      assignments: {
        orderBy: { startDate: "desc" },
        take: 10,
        include: { job: { select: { reference: true, title: true } } },
      },
    },
  });
}

/** Find the employee linked to a login user (for the worker/supervisor portal). */
export async function getEmployeeForUser(actor: ActorContext) {
  const db = forTenant(actor.tenantId!);
  return db.employee.findFirst({ where: { userId: actor.userId } });
}

// --- Qualifications ---

export const qualificationInputSchema = z.object({
  employeeId: z.string().min(1),
  type: z.nativeEnum(QualificationType),
  name: z.string().trim().min(1, "Name is required"),
  reference: z.string().trim().optional(),
  issuedAt: z.coerce.date().optional(),
  expiresAt: z.coerce.date().optional(),
});
export type QualificationInput = z.infer<typeof qualificationInputSchema>;

export async function addQualification(
  actor: ActorContext,
  input: QualificationInput,
) {
  authorize(actor, PERMISSIONS.WORKFORCE_MANAGE);
  const tenantId = actor.tenantId!;
  const parsed = qualificationInputSchema.parse(input);
  const db = forTenant(tenantId);
  const qual = await db.qualification.create({
    data: {
      tenantId,
      employeeId: parsed.employeeId,
      type: parsed.type,
      name: parsed.name,
      reference: parsed.reference || null,
      issuedAt: parsed.issuedAt ?? null,
      expiresAt: parsed.expiresAt ?? null,
    },
  });
  await recordAudit({
    action: "qualification.added",
    tenantId,
    actorId: actor.userId,
    targetType: "EMPLOYEE",
    targetId: parsed.employeeId,
    metadata: { type: parsed.type },
  });
  return qual;
}

/** Qualifications expiring within `days` (default 60), soonest first. */
export async function expiringQualifications(actor: ActorContext, days = 60) {
  authorize(actor, PERMISSIONS.WORKFORCE_VIEW);
  const db = forTenant(actor.tenantId!);
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() + days);
  return db.qualification.findMany({
    where: { expiresAt: { not: null, lte: cutoff } },
    orderBy: { expiresAt: "asc" },
    include: { employee: { select: { firstName: true, lastName: true } } },
  });
}

// --- Absences / holidays ---

export const absenceInputSchema = z.object({
  employeeId: z.string().min(1),
  type: z.nativeEnum(AbsenceType).default(AbsenceType.HOLIDAY),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  note: z.string().trim().optional(),
});
export type AbsenceInput = z.input<typeof absenceInputSchema>;

export async function recordAbsence(actor: ActorContext, input: AbsenceInput) {
  authorize(actor, PERMISSIONS.WORKFORCE_MANAGE);
  const tenantId = actor.tenantId!;
  const parsed = absenceInputSchema.parse(input);
  const db = forTenant(tenantId);
  const absence = await db.employeeAbsence.create({
    data: {
      tenantId,
      employeeId: parsed.employeeId,
      type: parsed.type,
      status: AbsenceStatus.APPROVED,
      startDate: parsed.startDate,
      endDate: parsed.endDate,
      note: parsed.note || null,
    },
  });
  await recordAudit({
    action: "absence.recorded",
    tenantId,
    actorId: actor.userId,
    targetType: "EMPLOYEE",
    targetId: parsed.employeeId,
  });
  return absence;
}
