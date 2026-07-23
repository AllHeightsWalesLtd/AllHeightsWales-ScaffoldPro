"use client";

import { useActionState } from "react";
import { createPoAction, type ProcState } from "./actions";
import { SubmitButton, FormError } from "@/components/ui";

export function PoForm({
  suppliers,
  stock,
}: {
  suppliers: { id: string; name: string }[];
  stock: { id: string; name: string }[];
}) {
  const [state, action] = useActionState<ProcState, FormData>(createPoAction, {});
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <select name="supplierId" required className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm">
        <option value="">Supplier…</option>
        {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
      <select name="stockItemId" className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm">
        <option value="">Stock item (optional)…</option>
        {stock.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
      <input name="description" placeholder="Description" required className="w-40 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
      <input name="quantity" type="number" step="any" placeholder="Qty" required className="w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
      <input name="unitCost" type="number" step="0.01" placeholder="£/unit" className="w-24 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
      <SubmitButton variant="secondary">Create PO</SubmitButton>
      <div className="w-full"><FormError message={state.error} /></div>
    </form>
  );
}
