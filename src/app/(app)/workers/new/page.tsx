"use client";

import { useActionState } from "react";
import { createEmployeeAction, type FormState } from "../actions";
import { PageHeader, Card, Field, SubmitButton, FormError } from "@/components/ui";

export default function NewWorkerPage() {
  const [state, action] = useActionState<FormState, FormData>(createEmployeeAction, {});
  return (
    <div className="max-w-xl">
      <PageHeader title="Add worker" />
      <Card>
        <form action={action} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="First name" name="firstName" required />
            <Field label="Last name" name="lastName" required />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Job role" name="jobRole" required placeholder="e.g. Advanced Scaffolder" />
            <Field label="Hourly rate (£)" name="hourlyRate" type="number" step="0.01" />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Email" name="email" type="email" />
            <Field label="Phone" name="phone" />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Emergency contact" name="emergencyContactName" />
            <Field label="Emergency phone" name="emergencyContactPhone" />
          </div>
          <FormError message={state.error} />
          <SubmitButton>Add worker</SubmitButton>
        </form>
      </Card>
    </div>
  );
}
