"use server";

import { revalidatePath } from "next/cache";
import { requireActor } from "@/server/auth/current";
import { completeTask } from "@/server/commercial/activity";

export async function completeTaskAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  await completeTask(actor, String(formData.get("id")));
  revalidatePath("/tasks");
}
