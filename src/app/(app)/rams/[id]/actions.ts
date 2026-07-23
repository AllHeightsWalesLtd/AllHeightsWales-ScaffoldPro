"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { requireActor } from "@/server/auth/current";
import { submitRamsForApproval, approveRams, acknowledgeRams } from "@/server/safety/rams";
import { messageOf } from "@/lib/action-utils";

export interface RamsState {
  error?: string;
  ok?: boolean;
}

export async function submitRamsAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const id = String(formData.get("ramsId"));
  await submitRamsForApproval(actor, id);
  revalidatePath(`/rams/${id}`);
}

export async function approveRamsAction(
  _prev: RamsState,
  formData: FormData,
): Promise<RamsState> {
  const actor = await requireActor();
  const id = String(formData.get("ramsId"));
  const hdrs = await headers();
  try {
    await approveRams(actor, id, {
      signerName: String(formData.get("signerName") ?? ""),
      signatureData: String(formData.get("signatureData") ?? ""),
      ipAddress: hdrs.get("x-forwarded-for") ?? undefined,
    });
    revalidatePath(`/rams/${id}`);
    return { ok: true };
  } catch (err) {
    return { error: messageOf(err) };
  }
}

export async function signRamsAction(
  _prev: RamsState,
  formData: FormData,
): Promise<RamsState> {
  const actor = await requireActor();
  const id = String(formData.get("ramsId"));
  try {
    await acknowledgeRams(actor, id, {
      employeeId: String(formData.get("employeeId") ?? ""),
      signerName: String(formData.get("signerName") ?? ""),
      signatureData: String(formData.get("signatureData") ?? ""),
    });
    revalidatePath(`/rams/${id}`);
    return { ok: true };
  } catch (err) {
    return { error: messageOf(err) };
  }
}
