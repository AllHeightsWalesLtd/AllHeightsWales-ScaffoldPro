"use server";

import { redirect } from "next/navigation";
import { requireActor } from "@/server/auth/current";
import { previewEstimate, createEstimate } from "@/server/estimator/estimates";
import { estimateInputSchema, type EstimateBreakdown } from "@/server/estimator/pricing";
import { isRedirect, messageOf } from "@/lib/action-utils";

/** Live pricing preview (no persistence). Returns the breakdown or an error. */
export async function previewEstimateAction(
  input: unknown,
): Promise<{ breakdown?: EstimateBreakdown; error?: string }> {
  const actor = await requireActor();
  try {
    const breakdown = await previewEstimate(actor, input);
    return { breakdown };
  } catch (err) {
    return { error: messageOf(err) };
  }
}

export interface SaveState {
  error?: string;
}

/** Persist an estimate. The input JSON is carried in a hidden field. */
export async function createEstimateAction(
  _prev: SaveState,
  formData: FormData,
): Promise<SaveState> {
  const actor = await requireActor();
  try {
    const input = estimateInputSchema.parse(
      JSON.parse(String(formData.get("inputJson") ?? "{}")),
    );
    const estimate = await createEstimate(actor, {
      customerId: String(formData.get("customerId") ?? "") || undefined,
      leadId: String(formData.get("leadId") ?? "") || undefined,
      siteId: String(formData.get("siteId") ?? "") || undefined,
      notesCustomer: String(formData.get("notesCustomer") ?? "") || undefined,
      notesInternal: String(formData.get("notesInternal") ?? "") || undefined,
      input,
    });
    redirect(`/estimates/${estimate.id}`);
  } catch (err) {
    if (isRedirect(err)) throw err;
    return { error: messageOf(err) };
  }
}
