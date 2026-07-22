import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActor } from "@/server/auth/current";
import { getEstimate } from "@/server/estimator/estimates";
import { hasPermission } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { PageHeader, Card, Badge } from "@/components/ui";
import { formatMoney, formatPercent, humanize } from "@/lib/format";
import type { EstimateBreakdown } from "@/server/estimator/pricing";
import { CreateQuotePanel } from "./CreateQuotePanel";

export default async function EstimateDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const actor = await requireActor();
  const estimate = await getEstimate(actor, id);
  if (!estimate) notFound();
  const canManage = hasPermission(actor, PERMISSIONS.CRM_MANAGE);
  const breakdown = estimate.breakdown as unknown as EstimateBreakdown;
  const existingQuote = estimate.quotes[0];

  return (
    <div className="max-w-4xl">
      <PageHeader
        title={`Estimate ${estimate.reference}`}
        subtitle={estimate.customer?.name ?? "No customer linked"}
        action={<Badge>{humanize(estimate.status)}</Badge>}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-3 text-sm font-semibold text-slate-700">Price breakdown</h2>
          <ul className="mb-3 space-y-1 text-sm">
            {breakdown.lineItems.map((li) => (
              <li key={li.key} className="flex justify-between">
                <span className="text-slate-600">{li.label}</span>
                <span className="tabular-nums">{formatMoney(li.amount)}</span>
              </li>
            ))}
          </ul>
          <dl className="space-y-1 border-t border-slate-100 pt-3 text-sm">
            <Row label="Net" value={formatMoney(breakdown.net)} />
            <Row label="VAT" value={formatMoney(breakdown.vat)} />
            <Row label="Total" value={formatMoney(breakdown.total)} bold />
          </dl>
        </Card>

        <Card>
          <h2 className="mb-3 text-sm font-semibold text-slate-700">Profitability</h2>
          <dl className="space-y-1 text-sm">
            <Row label="Selling price (net)" value={formatMoney(Number(estimate.sellingPrice))} />
            <Row label="Estimated cost" value={formatMoney(Number(estimate.estimatedCost))} />
            <Row label="Gross profit" value={formatMoney(Number(estimate.grossProfit))} bold />
            <Row label="Gross margin" value={formatPercent(Number(estimate.grossMargin))} />
            <Row label="Confidence" value={breakdown.confidence} />
          </dl>
          {breakdown.assumptions.length > 0 ? (
            <ul className="mt-3 list-disc space-y-0.5 pl-4 text-xs text-slate-400">
              {breakdown.assumptions.map((a, i) => <li key={i}>{a}</li>)}
            </ul>
          ) : null}
        </Card>
      </div>

      <Card className="mt-4">
        {existingQuote ? (
          <p className="text-sm">
            Quote created:{" "}
            <Link href={`/quotes/${existingQuote.id}`} className="font-medium text-brand-700 hover:underline">
              {existingQuote.reference}
            </Link>{" "}
            ({humanize(existingQuote.status)})
          </p>
        ) : canManage && estimate.customerId ? (
          <CreateQuotePanel
            estimateId={estimate.id}
            customerId={estimate.customerId}
            siteId={estimate.siteId ?? undefined}
            leadId={estimate.leadId ?? undefined}
          />
        ) : !estimate.customerId ? (
          <p className="text-sm text-slate-500">
            Link a customer to this estimate to raise a quote.
          </p>
        ) : (
          <p className="text-sm text-slate-500">You have read-only access.</p>
        )}
      </Card>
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
