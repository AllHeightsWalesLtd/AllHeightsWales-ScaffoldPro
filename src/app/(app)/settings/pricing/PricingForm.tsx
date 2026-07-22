"use client";

import { useActionState } from "react";
import { updatePricingAction, type PricingState } from "./actions";
import { SubmitButton, FormError } from "@/components/ui";
import type { PricingConfigValues } from "@/server/estimator/pricing";

function band(maxLifts: number | null): string {
  return maxLifts === null ? "8+ lifts (catch-all)" : `up to ${maxLifts} lifts`;
}
function towerBand(maxLift: number | null): string {
  return maxLift === null ? "thereafter" : `lifts up to ${maxLift}`;
}

export function PricingForm({ config }: { config: PricingConfigValues }) {
  const [state, action] = useActionState<PricingState, FormData>(updatePricingAction, {});

  return (
    <form action={action} className="space-y-6">
      <div className="grid grid-cols-2 gap-4">
        <Num label="Minimum charge (£)" name="minimumCharge" value={config.minimumCharge} />
        <Num label="VAT rate (%)" name="vatRatePercent" value={config.vatRatePercent} />
        <Num label="Included hire (weeks)" name="includedWeeks" value={config.includedWeeks} />
        <Num label="Additional hire period (weeks)" name="additionalHirePeriodWeeks" value={config.additionalHirePeriodWeeks} />
        <Num label="Additional hire (% per period)" name="additionalHirePercent" value={config.additionalHirePercent} />
      </div>

      <div>
        <h3 className="mb-2 text-sm font-semibold text-slate-700">Metre rates (£/m)</h3>
        <div className="space-y-2">
          {config.metreBands.map((b, i) => (
            <div key={i} className="flex items-center gap-3">
              <span className="w-40 text-sm text-slate-500">{band(b.maxLifts)}</span>
              <input
                name={`metre_${i}`}
                type="number"
                step="0.01"
                defaultValue={b.ratePerMetre}
                className="w-32 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
          ))}
        </div>
      </div>

      <div>
        <h3 className="mb-2 text-sm font-semibold text-slate-700">Tower rates (£/lift)</h3>
        <div className="space-y-2">
          {config.towerBands.map((b, i) => (
            <div key={i} className="flex items-center gap-3">
              <span className="w-40 text-sm text-slate-500">{towerBand(b.maxLift)}</span>
              <input
                name={`tower_${i}`}
                type="number"
                step="0.01"
                defaultValue={b.ratePerLift}
                className="w-32 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
          ))}
        </div>
      </div>

      <FormError message={state.error} />
      {state.saved ? (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">Pricing saved.</p>
      ) : null}
      <SubmitButton>Save pricing</SubmitButton>
    </form>
  );
}

function Num({ label, name, value }: { label: string; name: string; value: number }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
      <input
        name={name}
        type="number"
        step="0.01"
        defaultValue={value}
        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
      />
    </label>
  );
}
