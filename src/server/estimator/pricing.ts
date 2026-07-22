/**
 * Scaffold pricing engine.
 *
 * A pure, deterministic function that turns estimator inputs + a tenant's
 * pricing configuration into a full cost/price breakdown. No I/O here so it is
 * trivially unit-testable against the All Heights Wales reference numbers.
 *
 * AI note: this engine is deterministic and human-configurable. Any future
 * AI-suggested dimensions or prices must flow through here and be reviewed by a
 * person before use.
 */

import { z } from "zod";

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

export interface MetreBand {
  /** Inclusive upper bound on number of lifts; null = catch-all (highest). */
  maxLifts: number | null;
  ratePerMetre: number;
}

export interface TowerBand {
  /** Inclusive upper bound on the lift index; null = catch-all (highest). */
  maxLift: number | null;
  ratePerLift: number;
}

export interface PricingConfigValues {
  currency: string;
  minimumCharge: number;
  includedWeeks: number;
  additionalHirePercent: number;
  additionalHirePeriodWeeks: number;
  vatRatePercent: number;
  metreBands: MetreBand[];
  towerBands: TowerBand[];
}

/** All Heights Wales Ltd default pricing (also the SaaS default). */
export const DEFAULT_PRICING: PricingConfigValues = {
  currency: "GBP",
  minimumCharge: 200,
  includedWeeks: 12,
  additionalHirePercent: 20,
  additionalHirePeriodWeeks: 4,
  vatRatePercent: 20,
  metreBands: [
    { maxLifts: 2, ratePerMetre: 22.5 },
    { maxLifts: 4, ratePerMetre: 25 },
    { maxLifts: 8, ratePerMetre: 30 },
    { maxLifts: null, ratePerMetre: 35 },
  ],
  towerBands: [
    { maxLift: 2, ratePerLift: 100 },
    { maxLift: 8, ratePerLift: 150 },
    { maxLift: null, ratePerLift: 200 },
  ],
};

export const metreBandSchema = z.object({
  maxLifts: z.number().int().positive().nullable(),
  ratePerMetre: z.number().nonnegative(),
});

export const towerBandSchema = z.object({
  maxLift: z.number().int().positive().nullable(),
  ratePerLift: z.number().nonnegative(),
});

export const pricingConfigSchema = z.object({
  currency: z.string().min(1).default("GBP"),
  minimumCharge: z.number().nonnegative(),
  includedWeeks: z.number().int().nonnegative(),
  additionalHirePercent: z.number().nonnegative(),
  additionalHirePeriodWeeks: z.number().int().positive(),
  vatRatePercent: z.number().nonnegative(),
  metreBands: z.array(metreBandSchema).min(1),
  towerBands: z.array(towerBandSchema).min(1),
});

// ---------------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------------

export const towerInputSchema = z.object({
  name: z.string().optional(),
  lifts: z.number().int().nonnegative(),
});

export const additionalItemSchema = z.object({
  description: z.string().min(1),
  amount: z.number(),
});

export const discountSchema = z.object({
  type: z.enum(["amount", "percent"]),
  value: z.number().nonnegative(),
});

export const estimateCostsSchema = z.object({
  labour: z.number().nonnegative().default(0),
  materials: z.number().nonnegative().default(0),
  transport: z.number().nonnegative().default(0),
  supplier: z.number().nonnegative().default(0),
  permits: z.number().nonnegative().default(0),
  design: z.number().nonnegative().default(0),
  other: z.number().nonnegative().default(0),
});

export const estimateInputSchema = z.object({
  lengthMetres: z.number().nonnegative().default(0),
  numberOfLifts: z.number().int().nonnegative().default(0),
  elevations: z.number().int().positive().default(1),
  towers: z.array(towerInputSchema).default([]),
  additionalItems: z.array(additionalItemSchema).default([]),
  hireWeeks: z.number().int().nonnegative().default(12),
  discount: discountSchema.optional(),
  costs: estimateCostsSchema.default({
    labour: 0, materials: 0, transport: 0, supplier: 0,
    permits: 0, design: 0, other: 0,
  }),
  manualPriceOverride: z.number().nonnegative().optional(),
  vatApplicable: z.boolean().default(true),
});

export type EstimateInput = z.infer<typeof estimateInputSchema>;
export type EstimateCosts = z.infer<typeof estimateCostsSchema>;

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------

export interface LineItem {
  key: string;
  label: string;
  quantity?: number;
  unit?: string;
  unitPrice?: number;
  amount: number;
}

export type Confidence = "HIGH" | "MEDIUM" | "LOW";

export interface EstimateBreakdown {
  currency: string;
  lineItems: LineItem[];
  scaffoldCharge: number;
  towerCharge: number;
  coreCharge: number;
  minimumChargeApplied: boolean;
  additionalItemsTotal: number;
  extraWeeks: number;
  additionalHirePeriods: number;
  additionalHireCharge: number;
  subtotal: number;
  discountAmount: number;
  manualOverrideApplied: boolean;
  net: number;
  vat: number;
  total: number;
  estimatedCost: number;
  grossProfit: number;
  grossMargin: number; // 0..1
  confidence: Confidence;
  assumptions: string[];
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Round to pennies. Avoids float drift accumulating across a quote. */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Rate per metre for a scaffold with the given number of lifts. */
export function metreRateForLifts(
  lifts: number,
  bands: MetreBand[],
): number {
  const ordered = orderBands(bands, (b) => b.maxLifts);
  for (const band of ordered) {
    if (band.maxLifts === null || lifts <= band.maxLifts) {
      return band.ratePerMetre;
    }
  }
  return ordered[ordered.length - 1]?.ratePerMetre ?? 0;
}

/** Total price of a tower with the given number of lifts (cumulative bands). */
export function towerPrice(lifts: number, bands: TowerBand[]): number {
  const ordered = orderBands(bands, (b) => b.maxLift);
  let total = 0;
  for (let i = 1; i <= lifts; i++) {
    for (const band of ordered) {
      if (band.maxLift === null || i <= band.maxLift) {
        total += band.ratePerLift;
        break;
      }
    }
  }
  return round2(total);
}

/** Order bands ascending by bound, with the null (catch-all) band last. */
function orderBands<T>(bands: T[], bound: (b: T) => number | null): T[] {
  return [...bands].sort((a, b) => {
    const av = bound(a);
    const bv = bound(b);
    if (av === null) return 1;
    if (bv === null) return -1;
    return av - bv;
  });
}

// ---------------------------------------------------------------------------
// Engine
// ---------------------------------------------------------------------------

export function computeEstimate(
  rawInput: EstimateInput,
  config: PricingConfigValues,
): EstimateBreakdown {
  const input = estimateInputSchema.parse(rawInput);
  const lineItems: LineItem[] = [];
  const assumptions: string[] = [];

  // 1. Scaffold by the metre.
  const metreRate = metreRateForLifts(input.numberOfLifts, config.metreBands);
  const scaffoldCharge = round2(input.lengthMetres * metreRate);
  if (input.lengthMetres > 0) {
    lineItems.push({
      key: "scaffold",
      label: `Scaffold — ${input.lengthMetres}m at ${input.numberOfLifts} lift${input.numberOfLifts === 1 ? "" : "s"}`,
      quantity: input.lengthMetres,
      unit: "m",
      unitPrice: metreRate,
      amount: scaffoldCharge,
    });
  }

  // 2. Towers.
  let towerCharge = 0;
  input.towers.forEach((tower, i) => {
    const price = towerPrice(tower.lifts, config.towerBands);
    towerCharge += price;
    lineItems.push({
      key: `tower-${i}`,
      label: `${tower.name ?? "Tower"} — ${tower.lifts} lift${tower.lifts === 1 ? "" : "s"}`,
      quantity: tower.lifts,
      unit: "lift",
      amount: price,
    });
  });
  towerCharge = round2(towerCharge);

  // 3. Minimum charge on the core scaffold structure.
  let coreCharge = round2(scaffoldCharge + towerCharge);
  let minimumChargeApplied = false;
  if (coreCharge > 0 && coreCharge < config.minimumCharge) {
    lineItems.push({
      key: "minimum-charge-adjustment",
      label: `Minimum charge adjustment (min ${config.currency} ${config.minimumCharge.toFixed(2)})`,
      amount: round2(config.minimumCharge - coreCharge),
    });
    coreCharge = round2(config.minimumCharge);
    minimumChargeApplied = true;
    assumptions.push(`Minimum charge of ${config.minimumCharge} applied.`);
  }

  // 4. Additional priced items (returns, bridging, permits, transport, etc.).
  let additionalItemsTotal = 0;
  input.additionalItems.forEach((item, i) => {
    additionalItemsTotal += item.amount;
    lineItems.push({
      key: `additional-${i}`,
      label: item.description,
      amount: round2(item.amount),
    });
  });
  additionalItemsTotal = round2(additionalItemsTotal);

  // 5. Additional hire beyond the included period.
  const extraWeeks = Math.max(0, input.hireWeeks - config.includedWeeks);
  const additionalHirePeriods =
    extraWeeks > 0
      ? Math.ceil(extraWeeks / config.additionalHirePeriodWeeks)
      : 0;
  const additionalHireCharge = round2(
    coreCharge * (config.additionalHirePercent / 100) * additionalHirePeriods,
  );
  if (additionalHireCharge > 0) {
    lineItems.push({
      key: "additional-hire",
      label: `Additional hire — ${additionalHirePeriods} × ${config.additionalHirePeriodWeeks}-week period(s) at ${config.additionalHirePercent}%`,
      amount: additionalHireCharge,
    });
    assumptions.push(
      `${config.includedWeeks} weeks hire included; ${extraWeeks} extra week(s) charged as ${additionalHirePeriods} period(s).`,
    );
  }

  // 6. Subtotal, discount, override.
  const subtotal = round2(
    coreCharge + additionalItemsTotal + additionalHireCharge,
  );

  let discountAmount = 0;
  if (input.discount && input.discount.value > 0) {
    discountAmount =
      input.discount.type === "percent"
        ? round2(subtotal * (input.discount.value / 100))
        : round2(input.discount.value);
    if (discountAmount > subtotal) discountAmount = subtotal;
  }

  let net = round2(subtotal - discountAmount);
  let manualOverrideApplied = false;
  if (input.manualPriceOverride !== undefined) {
    net = round2(input.manualPriceOverride);
    manualOverrideApplied = true;
    assumptions.push("Manual price override applied.");
  }

  // 7. VAT + total.
  const vat = input.vatApplicable
    ? round2(net * (config.vatRatePercent / 100))
    : 0;
  const total = round2(net + vat);

  // 8. Cost + profitability.
  const c = input.costs;
  const estimatedCost = round2(
    c.labour + c.materials + c.transport + c.supplier + c.permits + c.design + c.other,
  );
  const grossProfit = round2(net - estimatedCost);
  const grossMargin = net > 0 ? round2((grossProfit / net) * 1000) / 1000 : 0;

  // 9. Confidence heuristic (never authoritative — a human reviews).
  const confidence = deriveConfidence(input, estimatedCost, manualOverrideApplied);
  if (estimatedCost === 0) {
    assumptions.push("No costs entered — gross profit assumes zero cost.");
  }

  return {
    currency: config.currency,
    lineItems,
    scaffoldCharge,
    towerCharge,
    coreCharge,
    minimumChargeApplied,
    additionalItemsTotal,
    extraWeeks,
    additionalHirePeriods,
    additionalHireCharge,
    subtotal,
    discountAmount,
    manualOverrideApplied,
    net,
    vat,
    total,
    estimatedCost,
    grossProfit,
    grossMargin,
    confidence,
    assumptions,
  };
}

function deriveConfidence(
  input: EstimateInput,
  estimatedCost: number,
  overrideApplied: boolean,
): Confidence {
  if (overrideApplied) return "LOW";
  const hasStructure = input.lengthMetres > 0 || input.towers.length > 0;
  if (!hasStructure) return "LOW";
  if (estimatedCost === 0) return "MEDIUM";
  return "HIGH";
}
