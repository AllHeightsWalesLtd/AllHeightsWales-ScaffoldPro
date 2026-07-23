"use client";

import { useActionState } from "react";
import { createStockAction, type StockState } from "./actions";
import { SubmitButton, FormError } from "@/components/ui";

const CATEGORIES = [
  "STANDARD", "LEDGER", "TRANSOM", "BOARD", "BASE_PLATE", "SOLE_BOARD", "JACK",
  "BRACE", "TUBE", "FITTING", "GATE", "LADDER", "STAIR_TOWER", "NETTING",
  "MONOFLEX", "SHRINK_WRAP", "DEBRIS_NETTING", "ANCILLARY",
];

export function StockForm() {
  const [state, action] = useActionState<StockState, FormData>(createStockAction, {});
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <select name="category" className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm">
        {CATEGORIES.map((c) => <option key={c} value={c}>{c.replace(/_/g, " ")}</option>)}
      </select>
      <input name="name" placeholder="Item name" required className="w-44 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
      <input name="unit" placeholder="unit" className="w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
      <input name="currentQuantity" type="number" step="any" placeholder="Qty" className="w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
      <input name="minimumQuantity" type="number" step="any" placeholder="Min" className="w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
      <input name="replacementCost" type="number" step="0.01" placeholder="£ repl." className="w-24 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
      <input name="location" placeholder="Location" className="w-28 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
      <SubmitButton variant="secondary">Add stock line</SubmitButton>
      <div className="w-full"><FormError message={state.error} /></div>
    </form>
  );
}
