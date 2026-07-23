"use server";

import { redirect } from "next/navigation";
import { InspectionResult } from "@prisma/client";
import { requireActor } from "@/server/auth/current";
import { completeInspection } from "@/server/safety/inspections";
import { isRedirect, messageOf } from "@/lib/action-utils";

export interface InspectionState {
  error?: string;
}

export async function completeInspectionAction(
  _prev: InspectionState,
  formData: FormData,
): Promise<InspectionState> {
  const actor = await requireActor();
  const inspectionId = String(formData.get("inspectionId"));
  const scaffoldId = String(formData.get("scaffoldId"));
  let checklist: { label: string; checked: boolean }[] = [];
  try {
    checklist = JSON.parse(String(formData.get("checklistJson") ?? "[]"));
  } catch {
    checklist = [];
  }
  try {
    await completeInspection(actor, inspectionId, {
      checklist,
      result: String(formData.get("result") ?? "PASS") as InspectionResult,
      notes: String(formData.get("notes") ?? "") || undefined,
      signature: {
        signerName: String(formData.get("signerName") ?? ""),
        signatureData: String(formData.get("signatureData") ?? ""),
      },
      defects: [],
    });
    redirect(`/scaffolds/${scaffoldId}`);
  } catch (err) {
    if (isRedirect(err)) throw err;
    return { error: messageOf(err) };
  }
}
