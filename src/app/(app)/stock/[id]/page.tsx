import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { requireActor } from "@/server/auth/current";
import { getStockItem } from "@/server/inventory/inventory";
import { qrSvg } from "@/server/safety/scaffold";
import { hasPermission } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { PageHeader, Card, Badge, SubmitButton } from "@/components/ui";
import { formatMoney, formatDateTime, humanize } from "@/lib/format";
import { adjustStockAction } from "../../yard/actions";

export default async function StockPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const actor = await requireActor();
  const data = await getStockItem(actor, id);
  if (!data) notFound();
  const { item, row } = data;
  const canManage = hasPermission(actor, PERMISSIONS.YARD_MANAGE);

  const hdrs = await headers();
  const proto = hdrs.get("x-forwarded-proto") ?? "http";
  const host = hdrs.get("host") ?? "localhost:3000";
  const qr = await qrSvg(`${proto}://${host}/stock/${id}`);

  return (
    <div className="max-w-4xl">
      <PageHeader
        title={item.name}
        subtitle={`${item.reference} · ${humanize(item.category)}`}
        action={row.lowStock ? <Badge tone="amber">Low stock</Badge> : <Badge tone="green">OK</Badge>}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Bucket label="Available" value={row.availableQuantity} tone="green" />
              <Bucket label="Allocated" value={row.allocatedQuantity} />
              <Bucket label="Damaged" value={row.damagedQuantity} tone={row.damagedQuantity ? "amber" : undefined} />
              <Bucket label="In repair" value={row.repairQuantity} />
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-y-2 text-sm sm:grid-cols-3">
              <Detail label="Total owned" value={String(row.currentQuantity)} />
              <Detail label="Minimum" value={String(row.minimumQuantity)} />
              <Detail label="Unit" value={item.unit ?? "—"} />
              <Detail label="Replacement cost" value={item.replacementCost ? formatMoney(Number(item.replacementCost)) : "—"} />
              <Detail label="Supplier" value={item.supplier?.name ?? "—"} />
              <Detail label="Location" value={item.location ?? "—"} />
            </dl>
          </Card>

          {canManage ? (
            <Card>
              <h2 className="mb-3 text-sm font-semibold text-slate-700">Adjust stock</h2>
              <form action={adjustStockAction} className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="stockItemId" value={item.id} />
                <select name="type" className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm">
                  <option value="RECEIPT">Receipt (+)</option>
                  <option value="ADJUST">Adjust (±)</option>
                  <option value="REPAIR">To repair</option>
                  <option value="WRITE_OFF">Write off (−)</option>
                </select>
                <input name="quantity" type="number" step="any" placeholder="Qty" required className="w-24 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
                <input name="reason" placeholder="Reason" className="flex-1 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
                <SubmitButton variant="secondary">Apply</SubmitButton>
              </form>
            </Card>
          ) : null}

          <Card>
            <h2 className="mb-2 text-sm font-semibold text-slate-700">Movement ledger</h2>
            {item.movements.length === 0 ? <p className="text-sm text-slate-400">No movements.</p> : (
              <table className="w-full text-sm">
                <tbody>
                  {item.movements.map((m) => (
                    <tr key={m.id} className="border-b border-slate-100">
                      <td className="py-1.5"><Badge>{humanize(m.type)}</Badge></td>
                      <td className="py-1.5">{Number(m.quantity)}</td>
                      <td className="py-1.5 text-slate-500">{m.reason ?? ""}</td>
                      <td className="py-1.5 text-right text-xs text-slate-400">{formatDateTime(m.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>

        <Card>
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Asset QR</h2>
          <div className="mx-auto max-w-[180px]" dangerouslySetInnerHTML={{ __html: qr }} />
          <p className="mt-2 text-center font-mono text-xs text-slate-400">{item.reference}</p>
        </Card>
      </div>
    </div>
  );
}

function Bucket({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className="rounded-lg bg-slate-50 p-3 text-center">
      <p className={`text-2xl font-bold ${tone === "green" ? "text-emerald-600" : tone === "amber" ? "text-amber-600" : ""}`}>{value}</p>
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
    </div>
  );
}
function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
