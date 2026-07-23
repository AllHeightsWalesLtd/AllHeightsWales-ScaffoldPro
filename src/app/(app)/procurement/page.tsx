import { requireActor } from "@/server/auth/current";
import { listSuppliers, listPurchaseOrders } from "@/server/inventory/procurement";
import { listStock } from "@/server/inventory/inventory";
import { hasPermission } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { PageHeader, Card, Badge, SubmitButton } from "@/components/ui";
import { formatMoney, formatDate, humanize } from "@/lib/format";
import { createSupplierAction, receivePoAction, sendPoAction } from "./actions";
import { PoForm } from "./PoForm";

const TONE: Record<string, string> = { RECEIVED: "green", SENT: "blue", DRAFT: "slate", PARTIALLY_RECEIVED: "amber", CANCELLED: "red" };

export default async function ProcurementPage() {
  const actor = await requireActor();
  const [suppliers, orders, stock] = await Promise.all([
    listSuppliers(actor),
    listPurchaseOrders(actor),
    listStock(actor),
  ]);
  const canManage = hasPermission(actor, PERMISSIONS.YARD_MANAGE);
  const outstanding = orders.filter((o) => o.status !== "RECEIVED" && o.status !== "CANCELLED");

  return (
    <div>
      <PageHeader title="Procurement" subtitle="Suppliers, purchase orders & deliveries" />

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label="Suppliers" value={suppliers.length} />
        <Stat label="Outstanding orders" value={outstanding.length} tone={outstanding.length ? "amber" : "green"} />
        <Stat label="Order value" value={formatMoney(orders.reduce((s, o) => s + o.lines.reduce((t, l) => t + Number(l.quantity) * Number(l.unitCost), 0), 0))} />
      </div>

      {canManage ? (
        <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <h2 className="mb-3 text-sm font-semibold text-slate-700">New supplier</h2>
            <form action={createSupplierAction} className="flex flex-wrap items-end gap-2">
              <input name="name" placeholder="Supplier name" required className="w-40 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
              <input name="contactName" placeholder="Contact" className="w-32 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
              <input name="email" placeholder="Email" className="w-40 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
              <SubmitButton variant="secondary">Add</SubmitButton>
            </form>
          </Card>
          <Card>
            <h2 className="mb-3 text-sm font-semibold text-slate-700">New purchase order</h2>
            <PoForm suppliers={suppliers.map((s) => ({ id: s.id, name: s.name }))} stock={stock.map((s) => ({ id: s.id, name: s.name }))} />
          </Card>
        </div>
      ) : null}

      <Card className="overflow-x-auto p-0">
        {orders.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-400">No purchase orders yet.</div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Ref</th><th className="px-4 py-3">Supplier</th><th className="px-4 py-3">Lines</th><th className="px-4 py-3">Value</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className="border-b border-slate-100">
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">{o.reference}</td>
                  <td className="px-4 py-3">{o.supplier.name}</td>
                  <td className="px-4 py-3">{o.lines.length}</td>
                  <td className="px-4 py-3">{formatMoney(o.lines.reduce((t, l) => t + Number(l.quantity) * Number(l.unitCost), 0))}</td>
                  <td className="px-4 py-3"><Badge tone={TONE[o.status] ?? "slate"}>{humanize(o.status)}</Badge></td>
                  <td className="px-4 py-3">
                    {canManage && o.status === "DRAFT" ? (
                      <form action={sendPoAction}><input type="hidden" name="poId" value={o.id} /><button className="text-xs text-brand-600 hover:underline">Mark sent</button></form>
                    ) : canManage && (o.status === "SENT" || o.status === "PARTIALLY_RECEIVED") ? (
                      <form action={receivePoAction}><input type="hidden" name="poId" value={o.id} /><button className="text-xs text-emerald-600 hover:underline">Receive</button></form>
                    ) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
