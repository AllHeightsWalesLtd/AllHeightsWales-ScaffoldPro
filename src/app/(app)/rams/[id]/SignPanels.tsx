"use client";

import { useActionState } from "react";
import { approveRamsAction, signRamsAction, type RamsState } from "./actions";
import { SignaturePad } from "@/components/SignaturePad";
import { SubmitButton, FormError } from "@/components/ui";

export function ApprovePanel({ ramsId }: { ramsId: string }) {
  const [state, action] = useActionState<RamsState, FormData>(approveRamsAction, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="ramsId" value={ramsId} />
      <p className="text-sm text-slate-600">
        A competent, authorised person must approve this RAMS. AI never approves safety documents.
      </p>
      <label className="block text-sm">
        <span className="mb-1 block font-medium text-slate-700">Approver name</span>
        <input name="signerName" required className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
      </label>
      <SignaturePad name="signatureData" testId="approve-signature" />
      <FormError message={state.error} />
      <SubmitButton>Approve RAMS</SubmitButton>
    </form>
  );
}

export function SignPanel({
  ramsId,
  employees,
}: {
  ramsId: string;
  employees: { id: string; name: string }[];
}) {
  const [state, action] = useActionState<RamsState, FormData>(signRamsAction, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="ramsId" value={ramsId} />
      <label className="block text-sm">
        <span className="mb-1 block font-medium text-slate-700">Worker</span>
        <select name="employeeId" required className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
          <option value="">— Select worker —</option>
          {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
        </select>
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium text-slate-700">Full name (as signed)</span>
        <input name="signerName" required className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
      </label>
      <SignaturePad name="signatureData" testId="sign-signature" />
      <FormError message={state.error} />
      {state.ok ? <p className="text-sm text-emerald-700">Signature recorded.</p> : null}
      <SubmitButton>Sign RAMS</SubmitButton>
    </form>
  );
}
