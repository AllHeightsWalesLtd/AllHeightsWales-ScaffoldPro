"use server";

import { revalidatePath } from "next/cache";
import { requireActor } from "@/server/auth/current";
import { signBriefing } from "@/server/safety/briefings";
import { messageOf } from "@/lib/action-utils";

export interface BriefingSignState {
  error?: string;
  ok?: boolean;
}

export async function signBriefingAction(
  _prev: BriefingSignState,
  formData: FormData,
): Promise<BriefingSignState> {
  const actor = await requireActor();
  const id = String(formData.get("briefingId"));
  try {
    await signBriefing(actor, id, {
      employeeId: String(formData.get("employeeId") ?? "") || undefined,
      signerName: String(formData.get("signerName") ?? ""),
      signatureData: String(formData.get("signatureData") ?? ""),
    });
    revalidatePath(`/briefings/${id}`);
    return { ok: true };
  } catch (err) {
    return { error: messageOf(err) };
  }
}
