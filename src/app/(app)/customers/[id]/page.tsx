import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActor } from "@/server/auth/current";
import { getCustomer } from "@/server/commercial/customers";
import { hasPermission } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { PageHeader, Card, Badge, LinkButton, SubmitButton } from "@/components/ui";
import { formatMoney, humanize } from "@/lib/format";
import { createSiteAction, createContactAction } from "../actions";

export default async function CustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const actor = await requireActor();
  const customer = await getCustomer(actor, id);
  if (!customer) notFound();
  const canManage = hasPermission(actor, PERMISSIONS.CRM_MANAGE);

  return (
    <div className="max-w-4xl">
      <PageHeader
        title={customer.name}
        subtitle={customer.reference}
        action={
          canManage ? (
            <LinkButton href={`/estimates/new?customerId=${customer.id}`}>New estimate</LinkButton>
          ) : undefined
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Contact details</h2>
          <dl className="grid grid-cols-2 gap-y-2 text-sm">
            <dt className="text-slate-500">Email</dt><dd>{customer.email ?? "—"}</dd>
            <dt className="text-slate-500">Phone</dt><dd>{customer.phone ?? "—"}</dd>
            <dt className="text-slate-500">Address</dt>
            <dd>{[customer.addressLine1, customer.city, customer.postcode].filter(Boolean).join(", ") || "—"}</dd>
            <dt className="text-slate-500">VAT</dt><dd>{customer.vatNumber ?? "—"}</dd>
          </dl>
        </Card>

        <Card>
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Contacts</h2>
          {customer.contacts.length === 0 ? (
            <p className="mb-3 text-sm text-slate-400">No contacts.</p>
          ) : (
            <ul className="mb-3 space-y-1 text-sm">
              {customer.contacts.map((c) => (
                <li key={c.id} className="flex items-center gap-2">
                  <span className="font-medium">{c.name}</span>
                  {c.isPrimary ? <Badge tone="blue">Primary</Badge> : null}
                  <span className="text-slate-500">{c.email ?? c.phone ?? ""}</span>
                </li>
              ))}
            </ul>
          )}
          {canManage ? (
            <form action={createContactAction} className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
              <input type="hidden" name="customerId" value={customer.id} />
              <input name="name" placeholder="Name" required className="flex-1 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
              <input name="email" placeholder="Email" className="flex-1 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
              <SubmitButton variant="secondary">Add contact</SubmitButton>
            </form>
          ) : null}
        </Card>
      </div>

      <Card className="mt-4">
        <h2 className="mb-2 text-sm font-semibold text-slate-700">Sites</h2>
        {customer.sites.length === 0 ? (
          <p className="mb-3 text-sm text-slate-400">No sites.</p>
        ) : (
          <ul className="mb-3 space-y-1 text-sm">
            {customer.sites.map((s) => (
              <li key={s.id}>
                <span className="font-medium">{s.name}</span>{" "}
                <span className="text-slate-500">
                  {[s.addressLine1, s.city, s.postcode].filter(Boolean).join(", ")}
                </span>
              </li>
            ))}
          </ul>
        )}
        {canManage ? (
          <form action={createSiteAction} className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
            <input type="hidden" name="customerId" value={customer.id} />
            <input name="name" placeholder="Site name" required className="flex-1 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
            <input name="postcode" placeholder="Postcode" className="w-32 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
            <SubmitButton variant="secondary">Add site</SubmitButton>
          </form>
        ) : null}
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Quotes</h2>
          {customer.quotes.length === 0 ? (
            <p className="text-sm text-slate-400">None yet.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {customer.quotes.map((q) => (
                <li key={q.id}>
                  <Link href={`/quotes/${q.id}`} className="text-brand-700 hover:underline">{q.reference}</Link>{" "}
                  — {humanize(q.status)}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Jobs</h2>
          {customer.jobs.length === 0 ? (
            <p className="text-sm text-slate-400">None yet.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {customer.jobs.map((j) => (
                <li key={j.id}>
                  <Link href={`/jobs/${j.id}`} className="text-brand-700 hover:underline">{j.reference}</Link>{" "}
                  — {humanize(j.status)} · {formatMoney(Number(j.contractValue))}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
