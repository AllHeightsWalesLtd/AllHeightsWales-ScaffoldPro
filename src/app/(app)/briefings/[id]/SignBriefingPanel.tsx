"use client";

import { useActionState } from "react";
import { signBriefingAction, type BriefingSignState } from "./actions";
import { SignaturePad } from "@/components/SignaturePad";
import { SubmitButton, FormError } from "@/components/ui";

export function SignBriefingPanel({
  briefingId,
  employees,
}: {
  briefingId: string;
  employees: { id: string; name: string }[];
}) {
  const [state, action] = useActionState<BriefingSignState, FormData>(signBriefingAction, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="briefingId" value={briefingId} />
      <label className="block text-sm">
        <span className="mb-1 block font-medium text-slate-700">Worker</span>
        <select name="employeeId" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
          <option value="">— Select worker —</option>
          {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
        </select>
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium text-slate-700">Full name (as signed)</span>
        <input name="signerName" required className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
      </label>
      <SignaturePad name="signatureData" testId="briefing-signature" />
      <FormError message={state.error} />
      {state.ok ? <p className="text-sm text-emerald-700">Signed.</p> : null}
      <SubmitButton>Sign</SubmitButton>
    </form>
  );
}
