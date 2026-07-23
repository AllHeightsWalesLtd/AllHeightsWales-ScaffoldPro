"use server";

import { revalidatePath } from "next/cache";
import { requireActor } from "@/server/auth/current";
import { markLoaded, returnLoadSheet, getLoadSheet } from "@/server/inventory/loadsheets";
import { messageOf } from "@/lib/action-utils";

export interface LoadSheetState {
  error?: string;
  ok?: boolean;
}

export async function markLoadedAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const id = String(formData.get("loadSheetId"));
  await markLoaded(actor, id);
  revalidatePath(`/loadsheets/${id}`);
  revalidatePath("/yard");
}

export async function returnLoadSheetAction(
  _prev: LoadSheetState,
  formData: FormData,
): Promise<LoadSheetState> {
  const actor = await requireActor();
  const id = String(formData.get("loadSheetId"));
  try {
    const sheet = await getLoadSheet(actor, id);
    if (!sheet) return { error: "Load sheet not found" };
    const returns = sheet.lines.map((line) => ({
      lineId: line.id,
      returnedQuantity: Number(formData.get(`returned_${line.id}`) ?? 0) || 0,
      damagedQuantity: Number(formData.get(`damaged_${line.id}`) ?? 0) || 0,
      missingQuantity: Number(formData.get(`missing_${line.id}`) ?? 0) || 0,
    }));
    await returnLoadSheet(actor, id, returns);
    revalidatePath(`/loadsheets/${id}`);
    revalidatePath("/yard");
    return { ok: true };
  } catch (err) {
    return { error: messageOf(err) };
  }
}
