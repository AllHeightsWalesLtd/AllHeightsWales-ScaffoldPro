"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { LeadStage, LeadSource } from "@prisma/client";
import { requireActor } from "@/server/auth/current";
import {
  createLead,
  setLeadStage,
  convertLeadToCustomer,
} from "@/server/commercial/leads";
import { isRedirect, messageOf } from "@/lib/action-utils";

export interface FormState {
  error?: string;
}

export async function createLeadAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const actor = await requireActor();
  const estimatedValueRaw = String(formData.get("estimatedValue") ?? "").trim();
  try {
    const lead = await createLead(actor, {
      title: String(formData.get("title") ?? ""),
      source: (String(formData.get("source") ?? "OTHER") as LeadSource),
      estimatedValue: estimatedValueRaw ? Number(estimatedValueRaw) : undefined,
      contactName: String(formData.get("contactName") ?? ""),
      contactEmail: String(formData.get("contactEmail") ?? ""),
      contactPhone: String(formData.get("contactPhone") ?? ""),
    });
    redirect(`/leads/${lead.id}`);
  } catch (err) {
    if (isRedirect(err)) throw err;
    return { error: messageOf(err) };
  }
}

export async function setStageAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const id = String(formData.get("id"));
  const stage = String(formData.get("stage")) as LeadStage;
  await setLeadStage(actor, id, stage, String(formData.get("lostReason") ?? "") || undefined);
  revalidatePath(`/leads/${id}`);
  revalidatePath("/leads");
}

export async function convertLeadAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const id = String(formData.get("id"));
  const customer = await convertLeadToCustomer(actor, id);
  redirect(`/customers/${customer.id}`);
}
