"use server";

import { revalidatePath } from "next/cache";
import { EntityType } from "@prisma/client";
import { requireActor } from "@/server/auth/current";
import { addNote } from "@/server/commercial/activity";

/** Add a note to any entity, then revalidate the referring page. */
export async function addNoteAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const body = String(formData.get("body") ?? "").trim();
  const redirectTo = String(formData.get("redirectTo") ?? "");
  if (!body) {
    if (redirectTo) revalidatePath(redirectTo);
    return;
  }
  await addNote(actor, {
    entityType: String(formData.get("entityType")) as EntityType,
    entityId: String(formData.get("entityId")),
    body,
  });
  if (redirectTo) revalidatePath(redirectTo);
}
