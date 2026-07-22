/**
 * Tenant pricing configuration access. Reads the tenant's PricingConfig,
 * falling back to (and lazily creating) the All Heights Wales defaults so a new
 * tenant can estimate immediately.
 */

import type { Prisma } from "@prisma/client";
import { prisma } from "@/server/db/client";
import {
  DEFAULT_PRICING,
  pricingConfigSchema,
  type PricingConfigValues,
} from "./pricing";

function toJson(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

/** Convert a stored PricingConfig row into validated engine values. */
function rowToValues(row: {
  currency: string;
  minimumCharge: unknown;
  includedWeeks: number;
  additionalHirePercent: unknown;
  additionalHirePeriodWeeks: number;
  vatRatePercent: unknown;
  metreBands: unknown;
  towerBands: unknown;
}): PricingConfigValues {
  return pricingConfigSchema.parse({
    currency: row.currency,
    minimumCharge: Number(row.minimumCharge),
    includedWeeks: row.includedWeeks,
    additionalHirePercent: Number(row.additionalHirePercent),
    additionalHirePeriodWeeks: row.additionalHirePeriodWeeks,
    vatRatePercent: Number(row.vatRatePercent),
    metreBands: row.metreBands,
    towerBands: row.towerBands,
  });
}

/** Get the tenant's pricing config, creating defaults on first use. */
export async function getPricingConfig(
  tenantId: string,
): Promise<PricingConfigValues> {
  const existing = await prisma.pricingConfig.findUnique({
    where: { tenantId },
  });
  if (existing) return rowToValues(existing);

  const created = await prisma.pricingConfig.create({
    data: {
      tenantId,
      currency: DEFAULT_PRICING.currency,
      minimumCharge: DEFAULT_PRICING.minimumCharge,
      includedWeeks: DEFAULT_PRICING.includedWeeks,
      additionalHirePercent: DEFAULT_PRICING.additionalHirePercent,
      additionalHirePeriodWeeks: DEFAULT_PRICING.additionalHirePeriodWeeks,
      vatRatePercent: DEFAULT_PRICING.vatRatePercent,
      metreBands: toJson(DEFAULT_PRICING.metreBands),
      towerBands: toJson(DEFAULT_PRICING.towerBands),
    },
  });
  return rowToValues(created);
}

/** Update a tenant's pricing config (validated). */
export async function updatePricingConfig(
  tenantId: string,
  values: PricingConfigValues,
): Promise<PricingConfigValues> {
  const parsed = pricingConfigSchema.parse(values);
  const saved = await prisma.pricingConfig.upsert({
    where: { tenantId },
    update: {
      currency: parsed.currency,
      minimumCharge: parsed.minimumCharge,
      includedWeeks: parsed.includedWeeks,
      additionalHirePercent: parsed.additionalHirePercent,
      additionalHirePeriodWeeks: parsed.additionalHirePeriodWeeks,
      vatRatePercent: parsed.vatRatePercent,
      metreBands: toJson(parsed.metreBands),
      towerBands: toJson(parsed.towerBands),
    },
    create: {
      tenantId,
      currency: parsed.currency,
      minimumCharge: parsed.minimumCharge,
      includedWeeks: parsed.includedWeeks,
      additionalHirePercent: parsed.additionalHirePercent,
      additionalHirePeriodWeeks: parsed.additionalHirePeriodWeeks,
      vatRatePercent: parsed.vatRatePercent,
      metreBands: toJson(parsed.metreBands),
      towerBands: toJson(parsed.towerBands),
    },
  });
  return rowToValues(saved);
}
