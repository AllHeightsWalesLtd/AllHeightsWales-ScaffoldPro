"use client";

import { useState } from "react";
import { useActionState } from "react";
import { completeInspectionAction, type InspectionState } from "./actions";
import { SignaturePad } from "@/components/SignaturePad";
import { SubmitButton, FormError } from "@/components/ui";

export function InspectionForm({
  inspectionId,
  scaffoldId,
  items,
}: {
  inspectionId: string;
  scaffoldId: string;
  items: { label: string; checked: boolean }[];
}) {
  const [checks, setChecks] = useState(items);
  const [state, action] = useActionState<InspectionState, FormData>(completeInspectionAction, {});

  function toggle(i: number) {
    setChecks((prev) => prev.map((c, idx) => (idx === i ? { ...c, checked: !c.checked } : c)));
  }

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="inspectionId" value={inspectionId} />
      <input type="hidden" name="scaffoldId" value={scaffoldId} />
      <input type="hidden" name="checklistJson" value={JSON.stringify(checks)} />

      <div className="space-y-1">
        {checks.map((c, i) => (
          <label key={i} className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={c.checked} onChange={() => toggle(i)} />
            <span>{c.label}</span>
          </label>
        ))}
      </div>

      <label className="block text-sm">
        <span className="mb-1 block font-medium text-slate-700">Result</span>
        <select name="result" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
          <option value="PASS">Pass</option>
          <option value="PASS_WITH_DEFECTS">Pass with defects</option>
          <option value="FAIL">Fail</option>
        </select>
      </label>

      <label className="block text-sm">
        <span className="mb-1 block font-medium text-slate-700">Notes</span>
        <textarea name="notes" rows={2} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
      </label>

      <label className="block text-sm">
        <span className="mb-1 block font-medium text-slate-700">Inspector name</span>
        <input name="signerName" required className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
      </label>

      <SignaturePad name="signatureData" testId="inspection-signature" />
      <FormError message={state.error} />
      <SubmitButton>Complete inspection</SubmitButton>
      <p className="text-xs text-slate-400">Completing this inspection automatically schedules the next 7-day inspection.</p>
    </form>
  );
}
