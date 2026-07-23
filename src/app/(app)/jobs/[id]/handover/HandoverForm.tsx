"use client";

import { useActionState } from "react";
import { completeHandoverAction, type HandoverState } from "./actions";
import { SignaturePad } from "@/components/SignaturePad";
import { Card, Field, TextareaField, SubmitButton, FormError } from "@/components/ui";

export function HandoverForm({
  jobId,
  defaultCustomer,
  defaultAddress,
}: {
  jobId: string;
  defaultCustomer: string;
  defaultAddress?: string;
}) {
  const [state, action] = useActionState<HandoverState, FormData>(completeHandoverAction, {});
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="jobId" value={jobId} />
      <Card>
        <h2 className="mb-3 text-sm font-semibold text-slate-700">Scaffold details</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Scaffold type" name="scaffoldType" placeholder="e.g. Independent access" defaultValue="Access" />
          <Field label="Address / location" name="address" defaultValue={defaultAddress} />
          <Field label="Length (m)" name="lengthMetres" type="number" step="any" />
          <Field label="Number of lifts" name="lifts" type="number" />
        </div>
        <div className="mt-4">
          <TextareaField label="Description" name="description" rows={2} />
        </div>
      </Card>

      <Card>
        <h2 className="mb-3 text-sm font-semibold text-slate-700">Customer sign-off</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Customer name" name="customerName" required defaultValue={defaultCustomer} />
          <Field label="Signed by (name)" name="signerName" required defaultValue={defaultCustomer} />
        </div>
        <div className="mt-4">
          <TextareaField label="Handover notes" name="notes" rows={2} />
        </div>
        <div className="mt-4">
          <SignaturePad name="signatureData" testId="handover-signature" />
        </div>
      </Card>

      <FormError message={state.error} />
      <SubmitButton>Complete handover & create digital twin</SubmitButton>
    </form>
  );
}
