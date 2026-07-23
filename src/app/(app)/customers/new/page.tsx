"use client";

import { useActionState } from "react";
import { createCustomerAction, type FormState } from "../actions";
import { PageHeader, Card, Field, SubmitButton, FormError } from "@/components/ui";

export default function NewCustomerPage() {
  const [state, action] = useActionState<FormState, FormData>(createCustomerAction, {});
  return (
    <div className="max-w-xl">
      <PageHeader title="New customer" />
      <Card>
        <form action={action} className="space-y-4">
          <Field label="Customer name" name="name" required placeholder="e.g. Jane Builder Ltd" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Email" name="email" type="email" />
            <Field label="Phone" name="phone" />
          </div>
          <Field label="Address" name="addressLine1" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="City" name="city" />
            <Field label="Postcode" name="postcode" />
          </div>
          <Field label="VAT number" name="vatNumber" />
          <FormError message={state.error} />
          <SubmitButton>Create customer</SubmitButton>
        </form>
      </Card>
    </div>
  );
}
