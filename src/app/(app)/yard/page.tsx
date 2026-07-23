import Link from "next/link";
import { requireActor } from "@/server/auth/current";
import { listStock } from "@/server/inventory/inventory";
import { yardDashboard } from "@/server/inventory/yard";
import { forecastSummary } from "@/server/inventory/forecasting";
import { hasPermission } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { PageHeader, Card, Badge, EmptyState } from "@/components/ui";
import { formatMoney, humanize } from "@/lib/format";
import { StockForm } from "./StockForm";

export default async function YardPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const actor = await requireActor();
  const sp = await searchParams;
  const [rows, yard, forecast] = await Promise.all([
    listStock(actor, { search: sp.q }),
    yardDashboard(actor),
    forecastSummary(actor),
  ]);
  const canManage = hasPermission(actor, PERMISSIONS.YARD_MANAGE);

  return (
    <div>
      <PageHeader title="Digital yard" subtitle="Live stock, load prep, returns & forecasting" />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        <Stat label="Stock lines" value={yard.lineCount} />
        <Stat label="Low stock" value={yard.lowStock.length} tone={yard.lowStock.length ? "amber" : "green"} />
        <Stat label="Damaged" value={yard.damaged.length} tone={yard.damaged.length ? "amber" : "green"} />
        <Stat label="In repair" value={yard.repair.length} />
        <Stat label="Stock value" value={formatMoney(yard.totalStockValue)} />
        <Stat label="Forecast spend" value={formatMoney(forecast.estimatedSpend)} tone={forecast.shortages.length ? "amber" : "green"} />
      </div>

      <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card>
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Load prep queue</h2>
          {yard.loadPrep.length === 0 ? <p className="text-sm text-slate-400">Empty.</p> : (
            <ul className="space-y-1 text-sm">
              {yard.loadPrep.map((l) => (
                <li key={l.id}><Link href={`/loadsheets/${l.id}`} className="text-brand-700 hover:underline">{l.reference}</Link> · {l.job.reference} · {l._count.lines} lines</li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Returns queue</h2>
          {yard.returnsQueue.length === 0 ? <p className="text-sm text-slate-400">Empty.</p> : (
            <ul className="space-y-1 text-sm">
              {yard.returnsQueue.map((l) => (
                <li key={l.id}><Link href={`/loadsheets/${l.id}`} className="text-brand-700 hover:underline">{l.reference}</Link> · {l.job.reference}</li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <h2 className="mb-2 text-sm font-semibold text-slate-700">AI forecast — recommended orders</h2>
          {forecast.shortages.length === 0 ? <p className="text-sm text-slate-400">No shortages projected.</p> : (
            <ul className="space-y-1 text-sm">
              {forecast.shortages.slice(0, 6).map((s) => (
                <li key={s.stockItemId} className="flex justify-between">
                  <span>{s.name}</span>
                  <span className="text-amber-700">buy {s.recommendedPurchase}{s.estimatedPurchaseCost != null ? ` (${formatMoney(s.estimatedPurchaseCost)})` : ""}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-slate-400">Recommendations require human review before ordering.</p>
        </Card>
      </div>

      {canManage ? (
        <Card className="mb-4">
          <h2 className="mb-3 text-sm font-semibold text-slate-700">Add stock line</h2>
          <StockForm />
        </Card>
      ) : null}

      <Card className="p-0">
        <form className="flex gap-2 border-b border-slate-100 p-3" method="get">
          <input name="q" defaultValue={sp.q} placeholder="Search assets…" className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm" />
          <button className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-50">Search</button>
        </form>
        {rows.length === 0 ? (
          <div className="p-6"><EmptyState title="No stock" hint="Add your first stock line above." /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-3">Ref</th>
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Available</th>
                  <th className="px-4 py-3">Allocated</th>
                  <th className="px-4 py-3">Damaged</th>
                  <th className="px-4 py-3">Total</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">
                      <Link href={`/stock/${r.id}`} className="hover:text-brand-700">{r.reference}</Link>
                    </td>
                    <td className="px-4 py-3">
                      <Link href={`/stock/${r.id}`} className="font-medium hover:text-brand-700">{r.name}</Link>
                      {r.lowStock ? <Badge tone="amber">Low</Badge> : null}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{humanize(r.category)}</td>
                    <td className="px-4 py-3 font-medium">{r.availableQuantity}{r.unit ? ` ${r.unit}` : ""}</td>
                    <td className="px-4 py-3">{r.allocatedQuantity}</td>
                    <td className="px-4 py-3">{r.damagedQuantity}</td>
                    <td className="px-4 py-3 text-slate-500">{r.currentQuantity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string | number; tone?: string }) {
  return (
    <Card>
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`mt-1 text-xl font-bold ${tone === "amber" ? "text-amber-600" : tone === "green" ? "text-emerald-600" : ""}`}>{value}</p>
    </Card>
  );
}
