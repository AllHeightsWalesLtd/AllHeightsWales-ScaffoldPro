"use client";

import { useActionState } from "react";
import { acceptQuoteAction, type AcceptState } from "./actions";
import { SignaturePad } from "./SignaturePad";

export function AcceptForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<AcceptState, FormData>(
    acceptQuoteAction,
    {},
  );

  if (state.acceptedJobRef) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-6 text-center">
        <p className="text-lg font-semibold text-emerald-800">Thank you — quote accepted</p>
        <p className="mt-1 text-sm text-emerald-700">
          Your job reference is <strong>{state.acceptedJobRef}</strong>. We will be in touch to schedule the works.
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
      <h2 className="text-base font-semibold text-slate-800">Accept this quote</h2>
      <input type="hidden" name="token" value={token} />

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-slate-700">Your full name</span>
        <input name="signerName" required
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
      </label>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">Email (optional)</span>
          <input name="signerEmail" type="email"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">PO reference (optional)</span>
          <input name="poReference"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </label>
      </div>

      <SignaturePad name="signatureData" />

      {state.error ? (
        <p role="alert" data-testid="accept-error" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      ) : null}

      <label className="flex items-start gap-2 text-sm text-slate-600">
        <input type="checkbox" required className="mt-1" />
        <span>I confirm I am authorised to accept this quotation on behalf of the customer and agree to the terms above.</span>
      </label>

      <button type="submit" disabled={pending}
        className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60">
        {pending ? "Submitting…" : "Accept quote"}
      </button>
    </form>
  );
}
