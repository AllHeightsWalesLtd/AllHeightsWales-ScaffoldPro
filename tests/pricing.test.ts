/**
 * Pricing engine unit tests. These pin the All Heights Wales reference rates so
 * a change to the engine that alters real quotes fails loudly.
 */

import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRICING,
  computeEstimate,
  metreRateForLifts,
  towerPrice,
  estimateInputSchema,
  type EstimateInput,
} from "@/server/estimator/pricing";

function input(partial: Partial<EstimateInput>): EstimateInput {
  return estimateInputSchema.parse(partial);
}

describe("metre rate bands", () => {
  const bands = DEFAULT_PRICING.metreBands;
  it("charges £22.50/m up to 2 lifts", () => {
    expect(metreRateForLifts(1, bands)).toBe(22.5);
    expect(metreRateForLifts(2, bands)).toBe(22.5);
  });
  it("charges £25/m for 2–4 lifts", () => {
    expect(metreRateForLifts(3, bands)).toBe(25);
    expect(metreRateForLifts(4, bands)).toBe(25);
  });
  it("charges £30/m for 4–8 lifts", () => {
    expect(metreRateForLifts(5, bands)).toBe(30);
    expect(metreRateForLifts(8, bands)).toBe(30);
  });
  it("charges £35/m for 8+ lifts", () => {
    expect(metreRateForLifts(9, bands)).toBe(35);
    expect(metreRateForLifts(20, bands)).toBe(35);
  });
});

describe("tower pricing (cumulative bands)", () => {
  const bands = DEFAULT_PRICING.towerBands;
  it("charges £100 per lift for the first 2 lifts", () => {
    expect(towerPrice(1, bands)).toBe(100);
    expect(towerPrice(2, bands)).toBe(200);
  });
  it("charges £150 per lift for lifts 3–8", () => {
    // 2×100 + 1×150
    expect(towerPrice(3, bands)).toBe(350);
    // 2×100 + 6×150
    expect(towerPrice(8, bands)).toBe(1100);
  });
  it("charges £200 per lift thereafter", () => {
    // 2×100 + 6×150 + 2×200 = 200 + 900 + 400
    expect(towerPrice(10, bands)).toBe(1500);
  });
});

describe("computeEstimate — end to end", () => {
  it("prices a simple scaffold by the metre", () => {
    const r = computeEstimate(
      input({ lengthMetres: 20, numberOfLifts: 3 }),
      DEFAULT_PRICING,
    );
    // 20m × £25 = £500
    expect(r.scaffoldCharge).toBe(500);
    expect(r.coreCharge).toBe(500);
    expect(r.net).toBe(500);
    expect(r.vat).toBe(100); // 20%
    expect(r.total).toBe(600);
  });

  it("applies the £200 minimum charge", () => {
    const r = computeEstimate(
      input({ lengthMetres: 5, numberOfLifts: 1 }),
      DEFAULT_PRICING,
    );
    // 5m × £22.50 = £112.50 → below £200 minimum.
    expect(r.minimumChargeApplied).toBe(true);
    expect(r.coreCharge).toBe(200);
    expect(r.net).toBe(200);
  });

  it("does not apply a minimum when there is no structure", () => {
    const r = computeEstimate(input({ lengthMetres: 0 }), DEFAULT_PRICING);
    expect(r.minimumChargeApplied).toBe(false);
    expect(r.coreCharge).toBe(0);
    expect(r.net).toBe(0);
  });

  it("prices towers alongside scaffold", () => {
    const r = computeEstimate(
      input({
        lengthMetres: 20,
        numberOfLifts: 3,
        towers: [{ lifts: 3 }],
      }),
      DEFAULT_PRICING,
    );
    // 500 + 350
    expect(r.towerCharge).toBe(350);
    expect(r.coreCharge).toBe(850);
  });

  it("charges 20% additional hire per 4-week period beyond 12 weeks", () => {
    const r = computeEstimate(
      input({ lengthMetres: 20, numberOfLifts: 3, hireWeeks: 20 }),
      DEFAULT_PRICING,
    );
    // 8 extra weeks → 2 periods → 40% of £500 = £200
    expect(r.extraWeeks).toBe(8);
    expect(r.additionalHirePeriods).toBe(2);
    expect(r.additionalHireCharge).toBe(200);
    expect(r.subtotal).toBe(700);
  });

  it("rounds partial hire periods up", () => {
    const r = computeEstimate(
      input({ lengthMetres: 20, numberOfLifts: 3, hireWeeks: 15 }),
      DEFAULT_PRICING,
    );
    // 3 extra weeks → 1 period → 20% of £500 = £100
    expect(r.additionalHirePeriods).toBe(1);
    expect(r.additionalHireCharge).toBe(100);
  });

  it("applies a percentage discount before VAT", () => {
    const r = computeEstimate(
      input({
        lengthMetres: 20,
        numberOfLifts: 3,
        discount: { type: "percent", value: 10 },
      }),
      DEFAULT_PRICING,
    );
    expect(r.discountAmount).toBe(50); // 10% of 500
    expect(r.net).toBe(450);
    expect(r.vat).toBe(90);
    expect(r.total).toBe(540);
  });

  it("computes gross profit and margin from costs", () => {
    const r = computeEstimate(
      input({
        lengthMetres: 20,
        numberOfLifts: 3,
        costs: { labour: 200, materials: 100, transport: 0, supplier: 0, permits: 0, design: 0, other: 0 },
      }),
      DEFAULT_PRICING,
    );
    expect(r.estimatedCost).toBe(300);
    expect(r.grossProfit).toBe(200); // 500 - 300
    expect(r.grossMargin).toBe(0.4); // 200/500
    expect(r.confidence).toBe("HIGH");
  });

  it("honours a manual price override and lowers confidence", () => {
    const r = computeEstimate(
      input({ lengthMetres: 20, numberOfLifts: 3, manualPriceOverride: 750 }),
      DEFAULT_PRICING,
    );
    expect(r.manualOverrideApplied).toBe(true);
    expect(r.net).toBe(750);
    expect(r.vat).toBe(150);
    expect(r.confidence).toBe("LOW");
  });

  it("can omit VAT", () => {
    const r = computeEstimate(
      input({ lengthMetres: 20, numberOfLifts: 3, vatApplicable: false }),
      DEFAULT_PRICING,
    );
    expect(r.vat).toBe(0);
    expect(r.total).toBe(500);
  });
});
