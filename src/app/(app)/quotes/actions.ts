"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireActor } from "@/server/auth/current";
import { createQuoteFromEstimate, sendQuote } from "@/server/quotes/quotes";
import { isRedirect, messageOf } from "@/lib/action-utils";

export interface FormState {
  error?: string;
}

/** Create a quote from an estimate (scope entered on the estimate page). */
export async function createQuoteAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const actor = await requireActor();
  try {
    const quote = await createQuoteFromEstimate(actor, {
      estimateId: String(formData.get("estimateId") ?? ""),
      customerId: String(formData.get("customerId") ?? ""),
      siteId: String(formData.get("siteId") ?? "") || undefined,
      leadId: String(formData.get("leadId") ?? "") || undefined,
      scope: String(formData.get("scope") ?? ""),
      paymentTerms: String(formData.get("paymentTerms") ?? "") || undefined,
      validityDays: Number(formData.get("validityDays") ?? 30) || 30,
      poReference: String(formData.get("poReference") ?? "") || undefined,
    });
    redirect(`/quotes/${quote.id}`);
  } catch (err) {
    if (isRedirect(err)) throw err;
    return { error: messageOf(err) };
  }
}

export async function sendQuoteAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const id = String(formData.get("id"));
  await sendQuote(actor, id);
  revalidatePath(`/quotes/${id}`);
  revalidatePath("/quotes");
}
