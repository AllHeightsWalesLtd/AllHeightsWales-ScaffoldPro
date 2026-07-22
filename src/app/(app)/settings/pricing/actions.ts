"use server";

import { revalidatePath } from "next/cache";
import { requireActor } from "@/server/auth/current";
import { authorize } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { getPricingConfig, updatePricingConfig } from "@/server/estimator/config";
import { messageOf } from "@/lib/action-utils";

export interface PricingState {
  error?: string;
  saved?: boolean;
}

export async function updatePricingAction(
  _prev: PricingState,
  formData: FormData,
): Promise<PricingState> {
  const actor = await requireActor();
  try {
    authorize(actor, PERMISSIONS.TENANT_ADMIN);
    const tenantId = actor.tenantId!;
    const current = await getPricingConfig(tenantId);

    const num = (k: string, fallback: number) => {
      const v = Number(formData.get(k));
      return Number.isFinite(v) ? v : fallback;
    };

    await updatePricingConfig(tenantId, {
      ...current,
      minimumCharge: num("minimumCharge", current.minimumCharge),
      includedWeeks: num("includedWeeks", current.includedWeeks),
      additionalHirePercent: num("additionalHirePercent", current.additionalHirePercent),
      additionalHirePeriodWeeks: num("additionalHirePeriodWeeks", current.additionalHirePeriodWeeks),
      vatRatePercent: num("vatRatePercent", current.vatRatePercent),
      metreBands: current.metreBands.map((b, i) => ({
        ...b,
        ratePerMetre: num(`metre_${i}`, b.ratePerMetre),
      })),
      towerBands: current.towerBands.map((b, i) => ({
        ...b,
        ratePerLift: num(`tower_${i}`, b.ratePerLift),
      })),
    });

    revalidatePath("/settings/pricing");
    return { saved: true };
  } catch (err) {
    return { error: messageOf(err) };
  }
}
