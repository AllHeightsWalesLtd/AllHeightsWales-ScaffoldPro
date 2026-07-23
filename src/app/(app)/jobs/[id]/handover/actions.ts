"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { requireActor } from "@/server/auth/current";
import { completeHandover } from "@/server/safety/handover";
import { isRedirect, messageOf } from "@/lib/action-utils";

export interface HandoverState {
  error?: string;
}

export async function completeHandoverAction(
  _prev: HandoverState,
  formData: FormData,
): Promise<HandoverState> {
  const actor = await requireActor();
  const jobId = String(formData.get("jobId"));
  const hdrs = await headers();
  const num = (k: string) => {
    const v = String(formData.get(k) ?? "").trim();
    return v ? Number(v) : undefined;
  };
  try {
    const { scaffold } = await completeHandover(
      actor,
      jobId,
      {
        customerName: String(formData.get("customerName") ?? ""),
        notes: String(formData.get("notes") ?? "") || undefined,
        signature: {
          signerName: String(formData.get("signerName") ?? ""),
          signatureData: String(formData.get("signatureData") ?? ""),
        },
        scaffold: {
          scaffoldType: String(formData.get("scaffoldType") ?? "") || undefined,
          description: String(formData.get("description") ?? "") || undefined,
          lengthMetres: num("lengthMetres"),
          lifts: num("lifts"),
          address: String(formData.get("address") ?? "") || undefined,
        },
      },
      { ipAddress: hdrs.get("x-forwarded-for") },
    );
    redirect(`/scaffolds/${scaffold.id}`);
  } catch (err) {
    if (isRedirect(err)) throw err;
    return { error: messageOf(err) };
  }
}
