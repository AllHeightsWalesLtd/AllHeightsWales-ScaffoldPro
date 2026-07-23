"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireActor } from "@/server/auth/current";
import { addJobStockMaterial, reserveForJob } from "@/server/inventory/reservations";
import { createLoadSheet } from "@/server/inventory/loadsheets";
import { isRedirect, messageOf } from "@/lib/action-utils";

export interface LogisticsState {
  error?: string;
  ok?: boolean;
}

export async function addJobStockAction(
  _prev: LogisticsState,
  formData: FormData,
): Promise<LogisticsState> {
  const actor = await requireActor();
  const jobId = String(formData.get("jobId"));
  try {
    await addJobStockMaterial(actor, jobId, {
      stockItemId: String(formData.get("stockItemId") ?? ""),
      quantity: Number(formData.get("quantity") ?? 0) || 0,
    });
    revalidatePath(`/jobs/${jobId}`);
    return { ok: true };
  } catch (err) {
    return { error: messageOf(err) };
  }
}

export async function reserveNowAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const jobId = String(formData.get("jobId"));
  await reserveForJob(actor, jobId);
  revalidatePath(`/jobs/${jobId}`);
}

export async function createLoadSheetAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const jobId = String(formData.get("jobId"));
  let sheetId: string | null = null;
  try {
    const sheet = await createLoadSheet(actor, jobId, {
      vehicleId: String(formData.get("vehicleId") ?? "") || undefined,
      driverEmployeeId: String(formData.get("driverEmployeeId") ?? "") || undefined,
    });
    sheetId = sheet.id;
  } catch (err) {
    if (isRedirect(err)) throw err;
    // Surface nothing fancy — revalidate the job so the user sees state.
    revalidatePath(`/jobs/${jobId}`);
    return;
  }
  redirect(`/loadsheets/${sheetId}`);
}
