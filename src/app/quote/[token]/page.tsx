import { notFound } from "next/navigation";
import { getQuoteByToken, markQuoteViewed } from "@/server/quotes/quotes";
import type { QuoteSnapshot } from "@/server/quotes/quotes";
import { formatMoney, formatDate } from "@/lib/format";
import { AcceptForm } from "./AcceptForm";

export const metadata = { title: "Your quotation — ScaffoldOS" };

export default async function PublicQuotePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const data = await getQuoteByToken(token);
  if (!data || !data.version) notFound();

  // Record that the customer has viewed the quote.
  await markQuoteViewed(token);

  const { quote, version } = data;
  const snapshot = version.snapshot as unknown as QuoteSnapshot;
  const tenant = quote.tenant;
  const brand = tenant.brandColor ?? "#2563eb";
  const isAccepted = quote.status === "ACCEPTED" || !!quote.acceptance;
  const isDeclined = quote.status === "DECLINED";
  const isExpired = quote.validUntil ? quote.validUntil.getTime() < Date.now() : false;

  return (
    <main className="min-h-screen bg-slate-100 py-8">
      <div className="mx-auto max-w-3xl px-4">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="px-6 py-5 text-white" style={{ backgroundColor: brand }}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-lg font-bold">{tenant.name}</p>
                <p className="text-xs opacity-90">
                  {[tenant.addressLine1, tenant.city, tenant.postcode].filter(Boolean).join(", ")}
                </p>
              </div>
              <div className="text-right text-sm">
                <p className="font-semibold">Quotation</p>
                <p className="font-mono text-xs opacity-90">{quote.reference}</p>
              </div>
            </div>
          </div>

          <div className="space-y-5 p-6">
            <div className="flex flex-wrap justify-between gap-4 text-sm">
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-400">To</p>
                <p className="font-medium">{quote.customer.name}</p>
                {quote.site ? <p className="text-slate-500">{quote.site.name}</p> : null}
              </div>
              <div className="text-right">
                <p className="text-xs uppercase tracking-wide text-slate-400">Valid until</p>
                <p className="font-medium">{formatDate(quote.validUntil)}</p>
              </div>
            </div>

            <div>
              <p className="mb-1 text-xs uppercase tracking-wide text-slate-400">Scope of works</p>
              <p className="whitespace-pre-wrap text-sm text-slate-700">{snapshot.scope}</p>
            </div>

            <div>
              <table className="w-full text-sm">
                <tbody>
                  {snapshot.lineItems.map((li) => (
                    <tr key={li.key} className="border-b border-slate-100">
                      <td className="py-2 text-slate-600">{li.label}</td>
                      <td className="py-2 text-right tabular-nums">{formatMoney(li.amount)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr><td className="pt-3 text-right text-slate-500">Net</td><td className="pt-3 text-right tabular-nums">{formatMoney(snapshot.totals.net)}</td></tr>
                  <tr><td className="text-right text-slate-500">VAT</td><td className="text-right tabular-nums">{formatMoney(snapshot.totals.vat)}</td></tr>
                  <tr className="font-bold"><td className="text-right">Total</td><td className="text-right tabular-nums">{formatMoney(snapshot.totals.total)}</td></tr>
                </tfoot>
              </table>
            </div>

            <div className="rounded-lg bg-slate-50 p-4 text-xs text-slate-500">
              <p><strong>Hire:</strong> {snapshot.hireWeeksIncluded} weeks included. {snapshot.additionalHireTerms}</p>
              <p className="mt-1"><strong>Payment terms:</strong> {snapshot.paymentTerms}</p>
              <p className="mt-1"><strong>Exclusions:</strong> {snapshot.exclusions.join("; ")}</p>
            </div>

            {isAccepted ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-6 text-center">
                <p className="text-lg font-semibold text-emerald-800">This quote has been accepted</p>
                {quote.acceptance ? (
                  <p className="mt-1 text-sm text-emerald-700">
                    Accepted by {quote.acceptance.signerName} on {formatDate(quote.acceptance.acceptedAt)}.
                  </p>
                ) : null}
              </div>
            ) : isDeclined ? (
              <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center text-red-700">
                This quote has been declined.
              </div>
            ) : isExpired ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-center text-amber-800">
                This quote has expired. Please contact us for an updated quotation.
              </div>
            ) : (
              <AcceptForm token={token} />
            )}
          </div>
        </div>
        <p className="mt-4 text-center text-xs text-slate-400">
          Powered by ScaffoldOS
        </p>
      </div>
    </main>
  );
}
