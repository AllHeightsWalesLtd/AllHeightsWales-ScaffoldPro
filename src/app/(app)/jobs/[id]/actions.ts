"use server";

import { revalidatePath } from "next/cache";
import { JobStatus } from "@prisma/client";
import { requireActor } from "@/server/auth/current";
import {
  scheduleJob,
  allocateCrew,
  allocateVehicle,
  removeAssignment,
  setSupervisor,
  addMaterial,
  updateProgress,
  completeJob,
  setJobStatus,
  addPhoto,
} from "@/server/jobs/operations";
import { clockIn, clockOut } from "@/server/attendance/attendance";
import { messageOf } from "@/lib/action-utils";

export interface JobActionState {
  error?: string;
  ok?: boolean;
  warnings?: string[];
}

function rev(id: string) {
  revalidatePath(`/jobs/${id}`);
  revalidatePath("/planning");
  revalidatePath("/jobs");
}

export async function scheduleJobAction(
  _prev: JobActionState,
  formData: FormData,
): Promise<JobActionState> {
  const actor = await requireActor();
  const id = String(formData.get("jobId"));
  try {
    await scheduleJob(actor, id, {
      scheduledStart: new Date(String(formData.get("scheduledStart"))),
      scheduledEnd: new Date(String(formData.get("scheduledEnd"))),
      supervisorEmployeeId: String(formData.get("supervisorEmployeeId") ?? "") || undefined,
      priority: (String(formData.get("priority") ?? "NORMAL") as never) || undefined,
    });
    rev(id);
    return { ok: true };
  } catch (err) {
    return { error: messageOf(err) };
  }
}

export async function allocateCrewAction(
  _prev: JobActionState,
  formData: FormData,
): Promise<JobActionState> {
  const actor = await requireActor();
  const id = String(formData.get("jobId"));
  const employeeIds = formData.getAll("employeeId").map(String).filter(Boolean);
  if (employeeIds.length === 0) return { error: "Select at least one worker." };
  try {
    const { conflicts } = await allocateCrew(actor, id, employeeIds);
    rev(id);
    return { ok: true, warnings: conflicts.map((c) => c.message) };
  } catch (err) {
    return { error: messageOf(err) };
  }
}

export async function allocateVehicleAction(
  _prev: JobActionState,
  formData: FormData,
): Promise<JobActionState> {
  const actor = await requireActor();
  const id = String(formData.get("jobId"));
  const vehicleId = String(formData.get("vehicleId") ?? "");
  if (!vehicleId) return { error: "Select a vehicle." };
  try {
    const { conflicts } = await allocateVehicle(actor, id, vehicleId);
    rev(id);
    return { ok: true, warnings: conflicts.map((c) => c.message) };
  } catch (err) {
    return { error: messageOf(err) };
  }
}

export async function removeAssignmentAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  await removeAssignment(actor, String(formData.get("assignmentId")));
  rev(String(formData.get("jobId")));
}

export async function setSupervisorAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const id = String(formData.get("jobId"));
  await setSupervisor(actor, id, String(formData.get("supervisorEmployeeId") ?? "") || null);
  rev(id);
}

export async function addMaterialAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const id = String(formData.get("jobId"));
  await addMaterial(actor, id, {
    description: String(formData.get("description") ?? ""),
    quantity: Number(formData.get("quantity") ?? 1) || 1,
    unit: String(formData.get("unit") ?? "") || undefined,
  });
  rev(id);
}

export async function updateProgressAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const id = String(formData.get("jobId"));
  await updateProgress(
    actor,
    id,
    Number(formData.get("percent") ?? 0),
    String(formData.get("note") ?? "") || undefined,
  );
  rev(id);
}

export async function setStatusAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const id = String(formData.get("jobId"));
  await setJobStatus(actor, id, String(formData.get("status")) as JobStatus);
  rev(id);
}

export async function completeJobAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const id = String(formData.get("jobId"));
  await completeJob(actor, id);
  rev(id);
}

export async function clockInAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const id = String(formData.get("jobId"));
  await clockIn(actor, {
    employeeId: String(formData.get("employeeId")),
    jobId: id,
  });
  rev(id);
}

export async function clockOutAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  await clockOut(actor, String(formData.get("recordId")));
  rev(String(formData.get("jobId")));
}

export async function addPhotoAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const id = String(formData.get("jobId"));
  const url = String(formData.get("url") ?? "");
  if (url) {
    await addPhoto(actor, id, {
      url,
      caption: String(formData.get("caption") ?? "") || undefined,
    });
  }
  rev(id);
}
