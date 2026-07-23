import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActor } from "@/server/auth/current";
import { getQuote } from "@/server/quotes/quotes";
import { hasPermission } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { PageHeader, Card, Badge, SubmitButton } from "@/components/ui";
import { formatMoney, formatDate, formatDateTime, humanize } from "@/lib/format";
import type { QuoteSnapshot } from "@/server/quotes/quotes";
import { sendQuoteAction } from "../actions";
import { CopyLink } from "./CopyLink";

const TONE: Record<string, string> = {
  ACCEPTED: "green", DECLINED: "red", EXPIRED: "red",
  SENT: "blue", VIEWED: "purple", DRAFT: "slate",
};

export default async function QuoteDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const actor = await requireActor();
  const quote = await getQuote(actor, id);
  if (!quote) notFound();
  const canManage = hasPermission(actor, PERMISSIONS.CRM_MANAGE);

  const current = quote.versions.find((v) => v.version === quote.currentVersion);
  const snapshot = current?.snapshot as unknown as QuoteSnapshot | undefined;

  return (
    <div className="max-w-4xl">
      <PageHeader
        title={`Quote ${quote.reference}`}
        subtitle={`${quote.customer.name}${quote.site ? ` · ${quote.site.name}` : ""}`}
        action={<Badge tone={TONE[quote.status] ?? "slate"}>{humanize(quote.status)}</Badge>}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Scope</h2>
          <p className="mb-4 whitespace-pre-wrap text-sm text-slate-700">{snapshot?.scope}</p>

          <h2 className="mb-2 text-sm font-semibold text-slate-700">Price breakdown</h2>
          <ul className="mb-3 space-y-1 text-sm">
            {snapshot?.lineItems.map((li) => (
              <li key={li.key} className="flex justify-between">
                <span className="text-slate-600">{li.label}</span>
                <span className="tabular-nums">{formatMoney(li.amount)}</span>
              </li>
            ))}
          </ul>
          <dl className="space-y-1 border-t border-slate-100 pt-3 text-sm">
            <Row label="Net" value={formatMoney(snapshot?.totals.net ?? 0)} />
            <Row label="VAT" value={formatMoney(snapshot?.totals.vat ?? 0)} />
            <Row label="Total" value={formatMoney(snapshot?.totals.total ?? 0)} bold />
          </dl>

          {snapshot ? (
            <div className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
              <p><strong>Hire:</strong> {snapshot.hireWeeksIncluded} weeks included ({snapshot.hireWeeksTotal} total). {snapshot.additionalHireTerms}</p>
              <p className="mt-1"><strong>Payment terms:</strong> {snapshot.paymentTerms}</p>
              <p className="mt-1"><strong>Exclusions:</strong> {snapshot.exclusions.join("; ")}</p>
            </div>
          ) : null}
        </Card>

        <Card>
          <h2 className="mb-3 text-sm font-semibold text-slate-700">Status & actions</h2>
          <dl className="mb-3 space-y-1 text-sm">
            <Row label="Valid until" value={formatDate(quote.validUntil)} />
            <Row label="Sent" value={quote.sentAt ? formatDateTime(quote.sentAt) : "—"} />
            <Row label="Viewed" value={quote.viewedAt ? formatDateTime(quote.viewedAt) : "—"} />
            <Row label="Version" value={`v${quote.currentVersion}`} />
          </dl>

          {canManage && (quote.status === "DRAFT" || quote.status === "APPROVED") ? (
            <form action={sendQuoteAction} className="mb-3">
              <input type="hidden" name="id" value={quote.id} />
              <SubmitButton>Mark as sent</SubmitButton>
            </form>
          ) : null}

          <div className="border-t border-slate-100 pt-3">
            <p className="mb-1 text-xs font-medium text-slate-500">Customer acceptance link</p>
            <CopyLink path={`/quote/${quote.publicToken}`} />
          </div>

          {quote.acceptance ? (
            <div className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm">
              <p className="font-medium text-emerald-800">Accepted</p>
              <p className="text-emerald-700">By {quote.acceptance.signerName}</p>
              <p className="text-xs text-emerald-600">{formatDateTime(quote.acceptance.acceptedAt)}</p>
              {quote.job ? (
                <p className="mt-2 text-sm">
                  Job created:{" "}
                  <Link href={`/jobs/${quote.job.id}`} className="font-medium text-brand-700 hover:underline">
                    {quote.job.reference}
                  </Link>
                </p>
              ) : null}
            </div>
          ) : null}
        </Card>
      </div>

      {quote.versions.length > 1 ? (
        <Card className="mt-4">
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Version history</h2>
          <ul className="space-y-1 text-sm">
            {quote.versions.map((v) => (
              <li key={v.id} className="flex justify-between">
                <span>v{v.version}</span>
                <span className="tabular-nums">{formatMoney(Number(v.total))}</span>
                <span className="text-slate-400">{formatDate(v.createdAt)}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between ${bold ? "font-bold" : ""}`}>
      <dt className={bold ? "" : "text-slate-500"}>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
