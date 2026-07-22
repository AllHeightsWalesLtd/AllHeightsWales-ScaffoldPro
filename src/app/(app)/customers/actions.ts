"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireActor } from "@/server/auth/current";
import { createCustomer, createSite, createContact } from "@/server/commercial/customers";
import { isRedirect, messageOf } from "@/lib/action-utils";

export interface FormState {
  error?: string;
}

export async function createCustomerAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const actor = await requireActor();
  try {
    const customer = await createCustomer(actor, {
      name: String(formData.get("name") ?? ""),
      email: String(formData.get("email") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      addressLine1: String(formData.get("addressLine1") ?? ""),
      city: String(formData.get("city") ?? ""),
      postcode: String(formData.get("postcode") ?? ""),
      vatNumber: String(formData.get("vatNumber") ?? ""),
    });
    redirect(`/customers/${customer.id}`);
  } catch (err) {
    if (isRedirect(err)) throw err;
    return { error: messageOf(err) };
  }
}

export async function createSiteAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const customerId = String(formData.get("customerId"));
  await createSite(actor, {
    customerId,
    name: String(formData.get("name") ?? ""),
    addressLine1: String(formData.get("addressLine1") ?? ""),
    city: String(formData.get("city") ?? ""),
    postcode: String(formData.get("postcode") ?? ""),
    accessNotes: String(formData.get("accessNotes") ?? ""),
  });
  revalidatePath(`/customers/${customerId}`);
}

export async function createContactAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const customerId = String(formData.get("customerId"));
  await createContact(actor, {
    customerId,
    name: String(formData.get("name") ?? ""),
    jobTitle: String(formData.get("jobTitle") ?? ""),
    email: String(formData.get("email") ?? ""),
    phone: String(formData.get("phone") ?? ""),
    isPrimary: formData.get("isPrimary") === "on",
  });
  revalidatePath(`/customers/${customerId}`);
}
