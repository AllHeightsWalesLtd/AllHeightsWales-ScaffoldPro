"use server";

import { revalidatePath } from "next/cache";
import { requireActor } from "@/server/auth/current";
import {
  reportVehicleDefect,
  resolveVehicleDefect,
  logVehicleCheck,
  logFuel,
  updateVehicleDetails,
} from "@/server/fleet/vehicles";

function rev(id: string) {
  revalidatePath(`/fleet/${id}`);
  revalidatePath("/fleet");
}

export async function reportDefectAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const id = String(formData.get("vehicleId"));
  await reportVehicleDefect(actor, id, {
    description: String(formData.get("description") ?? ""),
    severity: String(formData.get("severity") ?? "") || undefined,
  });
  rev(id);
}

export async function resolveDefectAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  await resolveVehicleDefect(actor, String(formData.get("defectId")));
  rev(String(formData.get("vehicleId")));
}

export async function logCheckAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const id = String(formData.get("vehicleId"));
  await logVehicleCheck(actor, id, {
    mileage: Number(formData.get("mileage") ?? 0) || undefined,
    passed: formData.get("passed") !== "no",
    notes: String(formData.get("notes") ?? "") || undefined,
  });
  rev(id);
}

export async function logFuelAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const id = String(formData.get("vehicleId"));
  await logFuel(actor, id, {
    cost: Number(formData.get("cost") ?? 0) || 0,
    litres: Number(formData.get("litres") ?? 0) || undefined,
    mileage: Number(formData.get("mileage") ?? 0) || undefined,
  });
  rev(id);
}

export async function updateVehicleAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const id = String(formData.get("vehicleId"));
  const d = (k: string) => (String(formData.get(k) ?? "") ? new Date(String(formData.get(k))) : undefined);
  await updateVehicleDetails(actor, id, {
    mileage: Number(formData.get("mileage") ?? 0) || undefined,
    motExpiry: d("motExpiry"),
    taxExpiry: d("taxExpiry"),
    insuranceExpiry: d("insuranceExpiry"),
    nextServiceAt: d("nextServiceAt"),
  });
  rev(id);
}
