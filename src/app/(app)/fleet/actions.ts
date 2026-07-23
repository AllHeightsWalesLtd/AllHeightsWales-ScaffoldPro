"use server";

import { revalidatePath } from "next/cache";
import { requireActor } from "@/server/auth/current";
import { createVehicle } from "@/server/fleet/vehicles";
import { messageOf } from "@/lib/action-utils";

export interface FormState {
  error?: string;
}

export async function createVehicleAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const actor = await requireActor();
  try {
    await createVehicle(actor, {
      registration: String(formData.get("registration") ?? ""),
      make: String(formData.get("make") ?? "") || undefined,
      model: String(formData.get("model") ?? "") || undefined,
      type: String(formData.get("type") ?? "") || undefined,
    });
    revalidatePath("/fleet");
    return {};
  } catch (err) {
    return { error: messageOf(err) };
  }
}
