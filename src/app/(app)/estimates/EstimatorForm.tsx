"use client";

import { useEffect, useState, useTransition } from "react";
import { useActionState } from "react";
import {
  previewEstimateAction,
  createEstimateAction,
  type SaveState,
} from "./actions";
import type { EstimateBreakdown } from "@/server/estimator/pricing";
import { Card, SubmitButton, FormError } from "@/components/ui";

interface CustomerOption {
  id: string;
  name: string;
}

function money(n: number, currency = "GBP") {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(n);
}

export function EstimatorForm({
  customers,
  defaultCustomerId,
  leadId,
  siteId,
}: {
  customers: CustomerOption[];
  defaultCustomerId?: string;
  leadId?: string;
  siteId?: string;
}) {
  const [lengthMetres, setLength] = useState(20);
  const [numberOfLifts, setLifts] = useState(3);
  const [elevations, setElevations] = useState(1);
  const [towerLifts, setTowerLifts] = useState(0);
  const [hireWeeks, setHireWeeks] = useState(12);
  const [labour, setLabour] = useState(0);
  const [materials, setMaterials] = useState(0);
  const [transport, setTransport] = useState(0);
  const [discountPercent, setDiscountPercent] = useState(0);
  const [customerId, setCustomerId] = useState(defaultCustomerId ?? "");

  const [breakdown, setBreakdown] = useState<EstimateBreakdown | null>(null);
  const [previewError, setPreviewError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const [saveState, saveAction] = useActionState<SaveState, FormData>(
    createEstimateAction,
    {},
  );

  function buildInput() {
    return {
      lengthMetres,
      numberOfLifts,
      elevations,
      towers: towerLifts > 0 ? [{ lifts: towerLifts }] : [],
      additionalItems: [],
      hireWeeks,
      discount: discountPercent > 0 ? { type: "percent" as const, value: discountPercent } : undefined,
      costs: { labour, materials, transport, supplier: 0, permits: 0, design: 0, other: 0 },
      vatApplicable: true,
    };
  }

  // Recompute the price whenever inputs change (debounced).
  useEffect(() => {
    const input = buildInput();
    const t = setTimeout(() => {
      startTransition(async () => {
        const res = await previewEstimateAction(input);
        if (res.error) {
          setPreviewError(res.error);
        } else {
          setPreviewError(undefined);
          setBreakdown(res.breakdown ?? null);
        }
      });
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lengthMetres, numberOfLifts, elevations, towerLifts, hireWeeks, labour, materials, transport, discountPercent]);

  const confidenceTone =
    breakdown?.confidence === "HIGH" ? "text-emerald-600"
      : breakdown?.confidence === "MEDIUM" ? "text-amber-600" : "text-red-600";

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card>
        <h2 className="mb-3 text-sm font-semibold text-slate-700">Scaffold</h2>
        <div className="grid grid-cols-2 gap-3">
          <NumberInput label="Length (m)" value={lengthMetres} onChange={setLength} />
          <NumberInput label="Number of lifts" value={numberOfLifts} onChange={setLifts} />
          <NumberInput label="Elevations" value={elevations} onChange={setElevations} min={1} />
          <NumberInput label="Tower lifts" value={towerLifts} onChange={setTowerLifts} />
          <NumberInput label="Hire (weeks)" value={hireWeeks} onChange={setHireWeeks} />
          <NumberInput label="Discount (%)" value={discountPercent} onChange={setDiscountPercent} />
        </div>

        <h2 className="mb-3 mt-5 text-sm font-semibold text-slate-700">
          Costs (for profit)
        </h2>
        <div className="grid grid-cols-3 gap-3">
          <NumberInput label="Labour (£)" value={labour} onChange={setLabour} />
          <NumberInput label="Materials (£)" value={materials} onChange={setMaterials} />
          <NumberInput label="Transport (£)" value={transport} onChange={setTransport} />
        </div>
      </Card>

      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-700">Price</h2>
          {breakdown ? (
            <span className={`text-xs font-medium ${confidenceTone}`}>
              {pending ? "Calculating…" : `${breakdown.confidence} confidence`}
            </span>
          ) : null}
        </div>

        {previewError ? <FormError message={previewError} /> : null}

        {breakdown ? (
          <>
            <ul className="mb-3 space-y-1 text-sm">
              {breakdown.lineItems.map((li) => (
                <li key={li.key} className="flex justify-between">
                  <span className="text-slate-600">{li.label}</span>
                  <span className="tabular-nums">{money(li.amount, breakdown.currency)}</span>
                </li>
              ))}
            </ul>
            <dl className="space-y-1 border-t border-slate-100 pt-3 text-sm">
              <Row label="Net" value={money(breakdown.net, breakdown.currency)} />
              <Row label={`VAT`} value={money(breakdown.vat, breakdown.currency)} />
              <Row label="Total" value={money(breakdown.total, breakdown.currency)} bold />
              <Row label="Estimated cost" value={money(breakdown.estimatedCost, breakdown.currency)} muted />
              <Row
                label="Gross profit / margin"
                value={`${money(breakdown.grossProfit, breakdown.currency)} · ${(breakdown.grossMargin * 100).toFixed(1)}%`}
                muted
              />
            </dl>
            {breakdown.assumptions.length > 0 ? (
              <ul className="mt-3 list-disc space-y-0.5 pl-4 text-xs text-slate-400">
                {breakdown.assumptions.map((a, i) => <li key={i}>{a}</li>)}
              </ul>
            ) : null}
          </>
        ) : (
          <p className="text-sm text-slate-400">Enter dimensions to see pricing.</p>
        )}

        <form action={saveAction} className="mt-5 space-y-3 border-t border-slate-100 pt-4">
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">Customer</span>
            <select
              name="customerId"
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">— Select customer —</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>
          <input type="hidden" name="leadId" value={leadId ?? ""} />
          <input type="hidden" name="siteId" value={siteId ?? ""} />
          <input type="hidden" name="inputJson" value={JSON.stringify(buildInput())} />
          <FormError message={saveState.error} />
          <p className="text-xs text-slate-400">
            AI-assisted suggestions (later phase) will always require this human review before saving.
          </p>
          <SubmitButton>Save estimate</SubmitButton>
        </form>
      </Card>
    </div>
  );
}

function NumberInput({
  label,
  value,
  onChange,
  min = 0,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  min?: number;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-500">{label}</span>
      <input
        type="number"
        value={value}
        min={min}
        step="any"
        onChange={(e) => onChange(Number(e.target.value) || 0)}
        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
      />
    </label>
  );
}

function Row({
  label,
  value,
  bold,
  muted,
}: {
  label: string;
  value: string;
  bold?: boolean;
  muted?: boolean;
}) {
  return (
    <div className={`flex justify-between ${bold ? "font-bold" : ""} ${muted ? "text-slate-500" : ""}`}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
