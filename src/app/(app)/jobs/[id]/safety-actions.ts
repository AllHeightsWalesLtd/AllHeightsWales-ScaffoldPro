"use server";

import { revalidatePath } from "next/cache";
import { BriefingType } from "@prisma/client";
import { requireActor } from "@/server/auth/current";
import { generateRamsForJob } from "@/server/safety/rams";
import { createBriefing } from "@/server/safety/briefings";
import { messageOf } from "@/lib/action-utils";

export interface SafetyState {
  error?: string;
  ok?: boolean;
}

export async function generateRamsAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const jobId = String(formData.get("jobId"));
  await generateRamsForJob(actor, jobId);
  revalidatePath(`/jobs/${jobId}`);
}

export async function createToolboxAction(
  _prev: SafetyState,
  formData: FormData,
): Promise<SafetyState> {
  const actor = await requireActor();
  const jobId = String(formData.get("jobId"));
  try {
    await createBriefing(actor, jobId, {
      type: (String(formData.get("type") ?? "TOOLBOX_TALK") as BriefingType),
      title: String(formData.get("title") ?? ""),
      content: String(formData.get("content") ?? ""),
    });
    revalidatePath(`/jobs/${jobId}`);
    return { ok: true };
  } catch (err) {
    return { error: messageOf(err) };
  }
}
