"use client";

import { useActionState } from "react";
import { addJobStockAction, type LogisticsState } from "./logistics-actions";
import { SubmitButton, FormError } from "@/components/ui";

export function AddStockForm({
  jobId,
  stock,
}: {
  jobId: string;
  stock: { id: string; label: string }[];
}) {
  const [state, action] = useActionState<LogisticsState, FormData>(addJobStockAction, {});
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="jobId" value={jobId} />
      <select name="stockItemId" required className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm">
        <option value="">— Select stock —</option>
        {stock.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
      </select>
      <input name="quantity" type="number" step="any" placeholder="Qty" required className="w-24 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
      <SubmitButton variant="secondary">Add material</SubmitButton>
      <div className="w-full"><FormError message={state.error} /></div>
    </form>
  );
}
