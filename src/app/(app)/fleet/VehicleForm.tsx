"use client";

import { useActionState } from "react";
import { createVehicleAction, type FormState } from "./actions";
import { SubmitButton, FormError } from "@/components/ui";

export function VehicleForm() {
  const [state, action] = useActionState<FormState, FormData>(createVehicleAction, {});
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input name="registration" placeholder="Registration" required className="w-36 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
      <input name="make" placeholder="Make" className="w-32 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
      <input name="model" placeholder="Model" className="w-32 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
      <input name="type" placeholder="Type (e.g. Flatbed)" className="w-40 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
      <SubmitButton variant="secondary">Add vehicle</SubmitButton>
      <div className="w-full"><FormError message={state.error} /></div>
    </form>
  );
}
