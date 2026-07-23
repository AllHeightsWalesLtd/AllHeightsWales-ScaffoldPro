"use server";

import { revalidatePath } from "next/cache";
import { StockCategory, StockMovementType } from "@prisma/client";
import { requireActor } from "@/server/auth/current";
import { createStockItem, adjustStock } from "@/server/inventory/inventory";
import { messageOf } from "@/lib/action-utils";

export interface StockState {
  error?: string;
  ok?: boolean;
}

export async function createStockAction(
  _prev: StockState,
  formData: FormData,
): Promise<StockState> {
  const actor = await requireActor();
  const n = (k: string) => {
    const v = String(formData.get(k) ?? "").trim();
    return v ? Number(v) : undefined;
  };
  try {
    await createStockItem(actor, {
      category: String(formData.get("category") ?? "TUBE") as StockCategory,
      name: String(formData.get("name") ?? ""),
      unit: String(formData.get("unit") ?? "") || undefined,
      currentQuantity: n("currentQuantity") ?? 0,
      minimumQuantity: n("minimumQuantity") ?? 0,
      replacementCost: n("replacementCost"),
      location: String(formData.get("location") ?? "") || undefined,
    });
    revalidatePath("/yard");
    return { ok: true };
  } catch (err) {
    return { error: messageOf(err) };
  }
}

export async function adjustStockAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const id = String(formData.get("stockItemId"));
  await adjustStock(
    actor,
    id,
    String(formData.get("type") ?? "ADJUST") as StockMovementType,
    Number(formData.get("quantity") ?? 0) || 0,
    String(formData.get("reason") ?? "") || undefined,
  );
  revalidatePath(`/stock/${id}`);
  revalidatePath("/yard");
}
