"use server";

import { revalidatePath } from "next/cache";
import { PlantType, PlantInspectionType } from "@prisma/client";
import { requireActor } from "@/server/auth/current";
import { createPlant, schedulePlantInspection, completePlantInspection } from "@/server/fleet/plant";

export async function createPlantAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  await createPlant(actor, {
    type: String(formData.get("type") ?? "OTHER") as PlantType,
    name: String(formData.get("name") ?? ""),
    serialNumber: String(formData.get("serialNumber") ?? "") || undefined,
    location: String(formData.get("location") ?? "") || undefined,
  });
  revalidatePath("/plant");
}

export async function scheduleInspectionAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const plantItemId = String(formData.get("plantItemId"));
  await schedulePlantInspection(actor, plantItemId, {
    type: String(formData.get("type") ?? "LOLER") as PlantInspectionType,
    dueAt: new Date(String(formData.get("dueAt"))),
  });
  revalidatePath(`/plant/${plantItemId}`);
}

export async function completeInspectionAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const plantItemId = String(formData.get("plantItemId"));
  await completePlantInspection(actor, String(formData.get("inspectionId")), {
    passed: formData.get("passed") !== "no",
    certificateRef: String(formData.get("certificateRef") ?? "") || undefined,
  });
  revalidatePath(`/plant/${plantItemId}`);
}
