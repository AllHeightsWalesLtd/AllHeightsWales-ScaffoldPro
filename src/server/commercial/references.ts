/**
 * Human-friendly, per-tenant reference numbers (LEAD-0001, QUO-0001, …).
 *
 * Uses an atomic increment on a per-tenant NumberSequence row. Accepts a
 * Prisma client or transaction client so it can participate in a larger
 * transaction (e.g. quote acceptance → job creation).
 */

import { prisma } from "@/server/db/client";
import type { Prisma, PrismaClient } from "@prisma/client";

export type ReferenceEntity =
  | "LEAD"
  | "CUSTOMER"
  | "SITE"
  | "ESTIMATE"
  | "QUOTE"
  | "JOB"
  | "EMPLOYEE"
  | "VEHICLE"
  | "RAMS"
  | "BRIEFING"
  | "HANDOVER"
  | "SCAFFOLD"
  | "INSPECTION"
  | "DEFECT"
  | "SUPPLIER"
  | "STOCK"
  | "LOADSHEET"
  | "PO"
  | "PLANT";

const PREFIX: Record<ReferenceEntity, string> = {
  LEAD: "LEAD",
  CUSTOMER: "CUS",
  SITE: "SITE",
  ESTIMATE: "EST",
  QUOTE: "QUO",
  JOB: "JOB",
  EMPLOYEE: "EMP",
  VEHICLE: "VEH",
  RAMS: "RAMS",
  BRIEFING: "TBT",
  HANDOVER: "HO",
  SCAFFOLD: "SCF",
  INSPECTION: "INS",
  DEFECT: "DEF",
  SUPPLIER: "SUP",
  STOCK: "STK",
  LOADSHEET: "LS",
  PO: "PO",
  PLANT: "PLT",
};

type Client = PrismaClient | Prisma.TransactionClient;

/**
 * Reserve and return the next reference for an entity within a tenant.
 * The increment is atomic, so concurrent callers receive distinct numbers.
 */
export async function nextReference(
  tenantId: string,
  entity: ReferenceEntity,
  client: Client = prisma,
): Promise<string> {
  // Ensure the row exists, then atomically increment and read the new value.
  await client.numberSequence.upsert({
    where: { tenantId_entity: { tenantId, entity } },
    create: { tenantId, entity, next: 1 },
    update: {},
  });
  const updated = await client.numberSequence.update({
    where: { tenantId_entity: { tenantId, entity } },
    data: { next: { increment: 1 } },
  });
  const value = updated.next - 1;
  return `${PREFIX[entity]}-${String(value).padStart(4, "0")}`;
}
