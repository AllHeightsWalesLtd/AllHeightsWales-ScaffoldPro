import Link from "next/link";
import { requireActor } from "@/server/auth/current";
import { listQuotes } from "@/server/quotes/quotes";
import { PageHeader, Card, EmptyState, Badge } from "@/components/ui";
import { formatMoney, formatDate, humanize } from "@/lib/format";

const TONE: Record<string, string> = {
  ACCEPTED: "green",
  DECLINED: "red",
  EXPIRED: "red",
  SENT: "blue",
  VIEWED: "purple",
  DRAFT: "slate",
};

export default async function QuotesPage() {
  const actor = await requireActor();
  const quotes = await listQuotes(actor);

  return (
    <div>
      <PageHeader title="Quotes" subtitle="Quotations and digital acceptance" />
      {quotes.length === 0 ? (
        <EmptyState
          title="No quotes yet"
          hint="Build an estimate, then raise a quote from it."
        />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Ref</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
              </tr>
            </thead>
            <tbody>
              {quotes.map((q) => {
                const total = q.versions
                  .slice()
                  .sort((a, b) => b.version - a.version)[0]?.total;
                return (
                  <tr key={q.id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">
                      <Link href={`/quotes/${q.id}`} className="hover:text-brand-700">{q.reference}</Link>
                    </td>
                    <td className="px-4 py-3">{q.customer.name}</td>
                    <td className="px-4 py-3 font-medium">{total ? formatMoney(Number(total)) : "—"}</td>
                    <td className="px-4 py-3"><Badge tone={TONE[q.status] ?? "slate"}>{humanize(q.status)}</Badge></td>
                    <td className="px-4 py-3 text-slate-500">{formatDate(q.createdAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
