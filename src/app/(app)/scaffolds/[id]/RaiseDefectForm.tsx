"use client";

import { useActionState } from "react";
import { raiseDefectAction, type ScaffoldState } from "./actions";
import { SubmitButton, FormError } from "@/components/ui";

export function RaiseDefectForm({ scaffoldId }: { scaffoldId: string }) {
  const [state, action] = useActionState<ScaffoldState, FormData>(raiseDefectAction, {});
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="scaffoldId" value={scaffoldId} />
      <textarea name="description" placeholder="Describe the defect…" required rows={2}
        className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
      <div className="flex gap-2">
        <select name="severity" className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm">
          <option value="MINOR">Minor</option>
          <option value="MAJOR">Major</option>
          <option value="CRITICAL">Critical</option>
        </select>
        <input name="targetDate" type="date" className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
        <SubmitButton variant="secondary">Raise defect</SubmitButton>
      </div>
      <FormError message={state.error} />
    </form>
  );
}
