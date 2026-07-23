"use client";

import { useActionState } from "react";
import { returnLoadSheetAction, type LoadSheetState } from "./actions";
import { SubmitButton, FormError } from "@/components/ui";

interface Line { id: string; name: string; quantity: number }

export function ReturnForm({ loadSheetId, lines }: { loadSheetId: string; lines: Line[] }) {
  const [state, action] = useActionState<LoadSheetState, FormData>(returnLoadSheetAction, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="loadSheetId" value={loadSheetId} />
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
            <th className="py-1">Item</th><th className="py-1">Out</th><th className="py-1">Returned</th><th className="py-1">Damaged</th><th className="py-1">Missing</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.id} className="border-b border-slate-100">
              <td className="py-1.5">{l.name}</td>
              <td className="py-1.5 text-slate-500">{l.quantity}</td>
              <td className="py-1.5"><input name={`returned_${l.id}`} type="number" step="any" defaultValue={l.quantity} className="w-20 rounded border border-slate-300 px-2 py-1" /></td>
              <td className="py-1.5"><input name={`damaged_${l.id}`} type="number" step="any" defaultValue={0} className="w-20 rounded border border-slate-300 px-2 py-1" /></td>
              <td className="py-1.5"><input name={`missing_${l.id}`} type="number" step="any" defaultValue={0} className="w-20 rounded border border-slate-300 px-2 py-1" /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <FormError message={state.error} />
      <SubmitButton>Process return</SubmitButton>
    </form>
  );
}
