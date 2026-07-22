import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActor } from "@/server/auth/current";
import { getLead } from "@/server/commercial/leads";
import { listNotes } from "@/server/commercial/activity";
import { hasPermission } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { LEAD_STAGES } from "@/server/commercial/leads";
import { PageHeader, Card, Badge, SubmitButton, LinkButton } from "@/components/ui";
import { formatMoney, formatDate, humanize } from "@/lib/format";
import { setStageAction, convertLeadAction } from "../actions";
import { addNoteAction } from "@/app/(app)/_actions/notes";

export default async function LeadDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const actor = await requireActor();
  const lead = await getLead(actor, id);
  if (!lead) notFound();

  const canManage = hasPermission(actor, PERMISSIONS.CRM_MANAGE);
  const notes = await listNotes(actor, "LEAD", id);

  return (
    <div className="max-w-3xl">
      <PageHeader
        title={lead.title}
        subtitle={`${lead.reference} · ${humanize(lead.source)}`}
        action={<Badge tone={lead.stage === "WON" ? "green" : lead.stage === "LOST" ? "red" : "slate"}>{humanize(lead.stage)}</Badge>}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Details</h2>
          <dl className="grid grid-cols-2 gap-y-2 text-sm">
            <dt className="text-slate-500">Contact</dt>
            <dd>{lead.contactName ?? "—"}</dd>
            <dt className="text-slate-500">Email</dt>
            <dd>{lead.contactEmail ?? "—"}</dd>
            <dt className="text-slate-500">Phone</dt>
            <dd>{lead.contactPhone ?? "—"}</dd>
            <dt className="text-slate-500">Estimated value</dt>
            <dd>{lead.estimatedValue ? formatMoney(Number(lead.estimatedValue)) : "—"}</dd>
            <dt className="text-slate-500">Customer</dt>
            <dd>
              {lead.customer ? (
                <Link href={`/customers/${lead.customer.id}`} className="text-brand-700 hover:underline">
                  {lead.customer.name}
                </Link>
              ) : "Not yet converted"}
            </dd>
            <dt className="text-slate-500">Created</dt>
            <dd>{formatDate(lead.createdAt)}</dd>
          </dl>
        </Card>

        <Card>
          <h2 className="mb-3 text-sm font-semibold text-slate-700">Actions</h2>
          {canManage ? (
            <div className="space-y-3">
              {!lead.customerId ? (
                <form action={convertLeadAction}>
                  <input type="hidden" name="id" value={lead.id} />
                  <SubmitButton>Convert to customer</SubmitButton>
                </form>
              ) : (
                <LinkButton
                  href={`/estimates/new?customerId=${lead.customerId}&leadId=${lead.id}`}
                  variant="primary"
                >
                  Create estimate
                </LinkButton>
              )}

              <form action={setStageAction} className="space-y-2 border-t border-slate-100 pt-3">
                <input type="hidden" name="id" value={lead.id} />
                <label className="block text-xs font-medium text-slate-500">Set stage</label>
                <select
                  name="stage"
                  defaultValue={lead.stage}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {LEAD_STAGES.map((s) => (
                    <option key={s} value={s}>{humanize(s)}</option>
                  ))}
                </select>
                <SubmitButton variant="secondary">Update stage</SubmitButton>
              </form>
            </div>
          ) : (
            <p className="text-sm text-slate-500">You have read-only access.</p>
          )}
        </Card>
      </div>

      {lead.estimates.length > 0 || lead.quotes.length > 0 ? (
        <Card className="mt-4">
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Commercial</h2>
          <ul className="space-y-1 text-sm">
            {lead.estimates.map((e) => (
              <li key={e.id}>
                <Link href={`/estimates/${e.id}`} className="text-brand-700 hover:underline">
                  Estimate {e.reference}
                </Link>{" "}
                — {formatMoney(Number(e.sellingPrice))}
              </li>
            ))}
            {lead.quotes.map((q) => (
              <li key={q.id}>
                <Link href={`/quotes/${q.id}`} className="text-brand-700 hover:underline">
                  Quote {q.reference}
                </Link>{" "}
                — {humanize(q.status)}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Card className="mt-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">Notes</h2>
        <form action={addNoteAction} className="mb-4 flex gap-2">
          <input type="hidden" name="entityType" value="LEAD" />
          <input type="hidden" name="entityId" value={lead.id} />
          <input type="hidden" name="redirectTo" value={`/leads/${lead.id}`} />
          <input
            name="body"
            placeholder="Add a note…"
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <SubmitButton variant="secondary">Add</SubmitButton>
        </form>
        {notes.length === 0 ? (
          <p className="text-sm text-slate-400">No notes yet.</p>
        ) : (
          <ul className="space-y-2">
            {notes.map((n) => (
              <li key={n.id} className="rounded-lg bg-slate-50 p-3 text-sm">
                <p>{n.body}</p>
                <p className="mt-1 text-xs text-slate-400">{formatDate(n.createdAt)}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
