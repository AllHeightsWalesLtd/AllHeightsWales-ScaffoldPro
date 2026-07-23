"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { EmploymentStatus, QualificationType, AbsenceType } from "@prisma/client";
import { requireActor } from "@/server/auth/current";
import {
  createEmployee,
  addQualification,
  recordAbsence,
} from "@/server/workforce/employees";
import { isRedirect, messageOf } from "@/lib/action-utils";

export interface FormState {
  error?: string;
}

export async function createEmployeeAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const actor = await requireActor();
  const rate = String(formData.get("hourlyRate") ?? "").trim();
  try {
    const emp = await createEmployee(actor, {
      firstName: String(formData.get("firstName") ?? ""),
      lastName: String(formData.get("lastName") ?? ""),
      jobRole: String(formData.get("jobRole") ?? ""),
      employmentStatus: (String(formData.get("employmentStatus") ?? "ACTIVE") as EmploymentStatus),
      hourlyRate: rate ? Number(rate) : undefined,
      email: String(formData.get("email") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      emergencyContactName: String(formData.get("emergencyContactName") ?? ""),
      emergencyContactPhone: String(formData.get("emergencyContactPhone") ?? ""),
    });
    redirect(`/workers/${emp.id}`);
  } catch (err) {
    if (isRedirect(err)) throw err;
    return { error: messageOf(err) };
  }
}

export async function addQualificationAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const employeeId = String(formData.get("employeeId"));
  await addQualification(actor, {
    employeeId,
    type: String(formData.get("type") ?? "OTHER") as QualificationType,
    name: String(formData.get("name") ?? ""),
    reference: String(formData.get("reference") ?? "") || undefined,
    expiresAt: String(formData.get("expiresAt") ?? "") ? new Date(String(formData.get("expiresAt"))) : undefined,
  });
  revalidatePath(`/workers/${employeeId}`);
}

export async function recordAbsenceAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const employeeId = String(formData.get("employeeId"));
  await recordAbsence(actor, {
    employeeId,
    type: String(formData.get("type") ?? "HOLIDAY") as AbsenceType,
    startDate: new Date(String(formData.get("startDate"))),
    endDate: new Date(String(formData.get("endDate"))),
    note: String(formData.get("note") ?? "") || undefined,
  });
  revalidatePath(`/workers/${employeeId}`);
}
