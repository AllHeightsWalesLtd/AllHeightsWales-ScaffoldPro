import Link from "next/link";
import { Card, Badge, SubmitButton } from "@/components/ui";
import { formatMoney, formatPercent, humanize } from "@/lib/format";
import { reserveNowAction, createLoadSheetAction } from "./logistics-actions";
import { AddStockForm } from "./AddStockForm";
import type { JobProfit } from "@/server/jobs/profitability";

interface MaterialRow { id: string; name: string; quantity: number; reserved: number }
interface SheetRow { id: string; reference: string; status: string }

export function LogisticsPanel({
  jobId,
  canManage,
  materials,
  stock,
  vehicles,
  loadSheets,
  profit,
}: {
  jobId: string;
  canManage: boolean;
  materials: MaterialRow[];
  stock: { id: string; label: string }[];
  vehicles: { id: string; label: string }[];
  loadSheets: SheetRow[];
  profit: JobProfit | null;
}) {
  const anyReserved = materials.some((m) => m.reserved > 0);
  return (
    <Card>
      <h2 className="mb-3 text-sm font-semibold text-slate-700">Materials & logistics</h2>

      {materials.length === 0 ? (
        <p className="mb-3 text-sm text-slate-400">No stock materials linked.</p>
      ) : (
        <ul className="mb-3 space-y-1 text-sm">
          {materials.map((m) => (
            <li key={m.id} className="flex items-center justify-between">
              <span>{m.name}</span>
              <span className="text-xs text-slate-500">{m.reserved}/{m.quantity} reserved</span>
            </li>
          ))}
        </ul>
      )}

      {canManage ? (
        <div className="space-y-3 border-t border-slate-100 pt-3">
          <AddStockForm jobId={jobId} stock={stock} />
          <div className="flex flex-wrap gap-2">
            <form action={reserveNowAction}>
              <input type="hidden" name="jobId" value={jobId} />
              <SubmitButton variant="secondary">Reserve now</SubmitButton>
            </form>
            {anyReserved ? (
              <form action={createLoadSheetAction} className="flex gap-2">
                <input type="hidden" name="jobId" value={jobId} />
                <select name="vehicleId" className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm">
                  <option value="">Vehicle…</option>
                  {vehicles.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
                </select>
                <SubmitButton>Create load sheet</SubmitButton>
              </form>
            ) : null}
          </div>
        </div>
      ) : null}

      {loadSheets.length > 0 ? (
        <div className="mt-3 border-t border-slate-100 pt-3">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Load sheets</p>
          <ul className="space-y-1 text-sm">
            {loadSheets.map((s) => (
              <li key={s.id} className="flex items-center justify-between">
                <Link href={`/loadsheets/${s.id}`} className="text-brand-700 hover:underline">{s.reference}</Link>
                <Badge tone={s.status === "RETURNED" ? "green" : "blue"}>{humanize(s.status)}</Badge>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {profit ? (
        <div className="mt-3 border-t border-slate-100 pt-3">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Live profitability</p>
          <dl className="space-y-0.5 text-sm">
            <Row label="Revenue" value={formatMoney(profit.revenue)} />
            <Row label="Expected cost" value={formatMoney(profit.expectedCost)} muted />
            <Row label="Actual cost" value={formatMoney(profit.actualCost)} muted />
            <Row label="Labour / fuel / material" value={`${formatMoney(profit.labourCost)} / ${formatMoney(profit.fuelCost)} / ${formatMoney(profit.materialCost)}`} muted />
            <Row label="Actual profit" value={`${formatMoney(profit.actualProfit)} · ${formatPercent(profit.margin)}`} bold />
            <Row label="Cost variance" value={formatMoney(profit.variance)} muted />
          </dl>
        </div>
      ) : null}
    </Card>
  );
}

function Row({ label, value, bold, muted }: { label: string; value: string; bold?: boolean; muted?: boolean }) {
  return (
    <div className={`flex justify-between ${bold ? "font-bold" : ""} ${muted ? "text-slate-500" : ""}`}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
