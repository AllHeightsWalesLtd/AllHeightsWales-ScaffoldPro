"use server";

import { revalidatePath } from "next/cache";
import { InspectionType, DefectSeverity, DefectStatus } from "@prisma/client";
import { requireActor } from "@/server/auth/current";
import { createInspection } from "@/server/safety/inspections";
import { raiseDefect, updateDefectStatus } from "@/server/safety/defects";
import { messageOf } from "@/lib/action-utils";

export interface ScaffoldState {
  error?: string;
  ok?: boolean;
}

export async function createInspectionAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const scaffoldId = String(formData.get("scaffoldId"));
  const when = String(formData.get("scheduledFor") ?? "");
  await createInspection(actor, scaffoldId, {
    type: String(formData.get("type") ?? "SEVEN_DAY") as InspectionType,
    scheduledFor: when ? new Date(when) : new Date(),
  });
  revalidatePath(`/scaffolds/${scaffoldId}`);
}

export async function raiseDefectAction(
  _prev: ScaffoldState,
  formData: FormData,
): Promise<ScaffoldState> {
  const actor = await requireActor();
  const scaffoldId = String(formData.get("scaffoldId"));
  try {
    await raiseDefect(actor, {
      scaffoldId,
      description: String(formData.get("description") ?? ""),
      severity: String(formData.get("severity") ?? "MINOR") as DefectSeverity,
      targetDate: String(formData.get("targetDate") ?? "") ? new Date(String(formData.get("targetDate"))) : undefined,
    });
    revalidatePath(`/scaffolds/${scaffoldId}`);
    return { ok: true };
  } catch (err) {
    return { error: messageOf(err) };
  }
}

export async function updateDefectAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const scaffoldId = String(formData.get("scaffoldId"));
  await updateDefectStatus(
    actor,
    String(formData.get("defectId")),
    String(formData.get("status")) as DefectStatus,
    String(formData.get("resolution") ?? "") || undefined,
  );
  revalidatePath(`/scaffolds/${scaffoldId}`);
}
