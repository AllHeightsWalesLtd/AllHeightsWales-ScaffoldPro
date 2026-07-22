"use client";

import { useActionState } from "react";
import { createLeadAction, type FormState } from "../actions";
import {
  PageHeader,
  Card,
  Field,
  SelectField,
  SubmitButton,
  FormError,
} from "@/components/ui";

const SOURCES = [
  "WEBSITE", "PHONE", "EMAIL", "REFERRAL", "REPEAT_CUSTOMER", "SOCIAL", "OTHER",
].map((v) => ({ value: v, label: v.replace(/_/g, " ") }));

export default function NewLeadPage() {
  const [state, action] = useActionState<FormState, FormData>(createLeadAction, {});
  return (
    <div className="max-w-xl">
      <PageHeader title="New lead" subtitle="Capture an enquiry" />
      <Card>
        <form action={action} className="space-y-4">
          <Field label="Enquiry title" name="title" required placeholder="e.g. Repair scaffold, 22 High St" />
          <SelectField label="Source" name="source" options={SOURCES} defaultValue="PHONE" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Contact name" name="contactName" />
            <Field label="Estimated value (£)" name="estimatedValue" type="number" step="0.01" />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Contact email" name="contactEmail" type="email" />
            <Field label="Contact phone" name="contactPhone" />
          </div>
          <FormError message={state.error} />
          <div className="flex gap-2">
            <SubmitButton>Create lead</SubmitButton>
          </div>
        </form>
      </Card>
    </div>
  );
}
