"use client";

import { useActionState } from "react";
import { createQuoteAction, type FormState } from "@/app/(app)/quotes/actions";
import { Field, TextareaField, SubmitButton, FormError } from "@/components/ui";

export function CreateQuotePanel({
  estimateId,
  customerId,
  siteId,
  leadId,
}: {
  estimateId: string;
  customerId: string;
  siteId?: string;
  leadId?: string;
}) {
  const [state, action] = useActionState<FormState, FormData>(createQuoteAction, {});
  return (
    <form action={action} className="space-y-3">
      <h2 className="text-sm font-semibold text-slate-700">Raise a quote</h2>
      <input type="hidden" name="estimateId" value={estimateId} />
      <input type="hidden" name="customerId" value={customerId} />
      <input type="hidden" name="siteId" value={siteId ?? ""} />
      <input type="hidden" name="leadId" value={leadId ?? ""} />
      <TextareaField
        label="Scope of works"
        name="scope"
        required
        defaultValue="Supply, erect, hire and dismantle access scaffolding as discussed."
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Validity (days)" name="validityDays" type="number" defaultValue={30} />
        <Field label="PO reference (optional)" name="poReference" />
      </div>
      <FormError message={state.error} />
      <SubmitButton>Create quote</SubmitButton>
    </form>
  );
}
