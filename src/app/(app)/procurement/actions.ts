"use server";

import { revalidatePath } from "next/cache";
import { requireActor } from "@/server/auth/current";
import { createSupplier, createPurchaseOrder, receivePurchaseOrder, markPoSent } from "@/server/inventory/procurement";
import { messageOf } from "@/lib/action-utils";

export interface ProcState {
  error?: string;
  ok?: boolean;
}

export async function createSupplierAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  await createSupplier(actor, {
    name: String(formData.get("name") ?? ""),
    contactName: String(formData.get("contactName") ?? "") || undefined,
    email: String(formData.get("email") ?? "") || undefined,
    phone: String(formData.get("phone") ?? "") || undefined,
  });
  revalidatePath("/procurement");
}

export async function createPoAction(
  _prev: ProcState,
  formData: FormData,
): Promise<ProcState> {
  const actor = await requireActor();
  try {
    await createPurchaseOrder(actor, {
      supplierId: String(formData.get("supplierId") ?? ""),
      lines: [{
        stockItemId: String(formData.get("stockItemId") ?? "") || undefined,
        description: String(formData.get("description") ?? ""),
        quantity: Number(formData.get("quantity") ?? 0) || 0,
        unitCost: Number(formData.get("unitCost") ?? 0) || 0,
      }],
    });
    revalidatePath("/procurement");
    return { ok: true };
  } catch (err) {
    return { error: messageOf(err) };
  }
}

export async function receivePoAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  await receivePurchaseOrder(actor, String(formData.get("poId")));
  revalidatePath("/procurement");
  revalidatePath("/yard");
}

export async function sendPoAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  await markPoSent(actor, String(formData.get("poId")));
  revalidatePath("/procurement");
}
