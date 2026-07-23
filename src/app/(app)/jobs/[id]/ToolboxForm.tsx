"use client";

import { useActionState } from "react";
import { createToolboxAction, type SafetyState } from "./safety-actions";
import { SubmitButton, FormError } from "@/components/ui";

export function ToolboxForm({ jobId }: { jobId: string }) {
  const [state, action] = useActionState<SafetyState, FormData>(createToolboxAction, {});
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="jobId" value={jobId} />
      <div className="flex gap-2">
        <select name="type" className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm">
          <option value="TOOLBOX_TALK">Toolbox talk</option>
          <option value="SITE_INDUCTION">Site induction</option>
        </select>
        <input name="title" placeholder="Title" required className="flex-1 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
      </div>
      <textarea name="content" placeholder="Key points covered…" required rows={2}
        className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
      <FormError message={state.error} />
      <SubmitButton variant="secondary">Deliver talk</SubmitButton>
    </form>
  );
}
