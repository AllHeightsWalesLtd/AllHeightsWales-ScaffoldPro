/**
 * Inventory: stock lines with quantity buckets and an append-only movement
 * ledger. Availability is always derived (current − allocated − damaged −
 * repair) so buckets can never drift from the ledger.
 *
 * `applyMovement` is the single mutation primitive — every quantity change goes
 * through it, writes a StockMovement, and (for tenant safety) runs inside a
 * transaction with an explicit tenantId.
 */

import { randomBytes } from "node:crypto";
import { z } from "zod";
import { StockCategory, StockMovementType, type Prisma } from "@prisma/client";
import { forTenant, prisma } from "@/server/db/client";
import { authorize, type ActorContext } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { recordAudit } from "@/server/audit/log";
import { nextReference } from "@/server/commercial/references";

export interface Buckets {
  currentQuantity: number;
  allocatedQuantity: number;
  damagedQuantity: number;
  repairQuantity: number;
}

export function availableOf(b: Buckets): number {
  return round2(b.currentQuantity - b.allocatedQuantity - b.damagedQuantity - b.repairQuantity);
}
function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}
function newToken(): string {
  return randomBytes(16).toString("base64url");
}

/** Bucket deltas for a movement type (quantity positive, except ADJUST). */
function deltas(type: StockMovementType, qty: number): Partial<Buckets> {
  switch (type) {
    case "RECEIPT": return { currentQuantity: qty };
    case "RESERVE": return { allocatedQuantity: qty };
    case "RELEASE": return { allocatedQuantity: -qty };
    case "RETURN": return { allocatedQuantity: -qty };
    case "LOAD": return {};
    case "DAMAGE": return { allocatedQuantity: -qty, damagedQuantity: qty };
    case "REPAIR": return { damagedQuantity: -qty, repairQuantity: qty };
    case "WRITE_OFF": return { allocatedQuantity: -qty, currentQuantity: -qty };
    case "ADJUST": return { currentQuantity: qty }; // qty may be negative
    default: return {};
  }
}

/**
 * Apply a stock movement inside a transaction. Returns the updated item.
 * Guards against reserving more than is available.
 */
export async function applyMovement(
  tx: Prisma.TransactionClient,
  params: {
    tenantId: string;
    stockItemId: string;
    type: StockMovementType;
    quantity: number;
    jobId?: string | null;
    loadSheetId?: string | null;
    reason?: string;
    actorUserId?: string | null;
  },
) {
  const item = await tx.stockItem.findFirst({ where: { id: params.stockItemId, tenantId: params.tenantId } });
  if (!item) throw new Error("Stock item not found");

  const cur: Buckets = {
    currentQuantity: Number(item.currentQuantity),
    allocatedQuantity: Number(item.allocatedQuantity),
    damagedQuantity: Number(item.damagedQuantity),
    repairQuantity: Number(item.repairQuantity),
  };
  if (params.type === "RESERVE" && params.quantity > availableOf(cur) + 1e-9) {
    throw new Error("Insufficient available stock to reserve");
  }
  const d = deltas(params.type, params.quantity);
  const next: Buckets = {
    currentQuantity: round2(cur.currentQuantity + (d.currentQuantity ?? 0)),
    allocatedQuantity: round2(Math.max(0, cur.allocatedQuantity + (d.allocatedQuantity ?? 0))),
    damagedQuantity: round2(Math.max(0, cur.damagedQuantity + (d.damagedQuantity ?? 0))),
    repairQuantity: round2(Math.max(0, cur.repairQuantity + (d.repairQuantity ?? 0))),
  };

  await tx.stockMovement.create({
    data: {
      tenantId: params.tenantId,
      stockItemId: params.stockItemId,
      type: params.type,
      quantity: params.quantity,
      jobId: params.jobId ?? null,
      loadSheetId: params.loadSheetId ?? null,
      reason: params.reason ?? null,
      actorUserId: params.actorUserId ?? null,
    },
  });
  return tx.stockItem.update({ where: { id: params.stockItemId }, data: next });
}

// ---------------------------------------------------------------------------
// Stock item CRUD + queries
// ---------------------------------------------------------------------------

export const stockItemInputSchema = z.object({
  category: z.nativeEnum(StockCategory),
  name: z.string().trim().min(1, "Name is required"),
  unit: z.string().trim().optional(),
  currentQuantity: z.number().nonnegative().default(0),
  minimumQuantity: z.number().nonnegative().default(0),
  purchaseValue: z.number().nonnegative().optional(),
  replacementCost: z.number().nonnegative().optional(),
  supplierId: z.string().optional(),
  location: z.string().trim().optional(),
});
export type StockItemInput = z.input<typeof stockItemInputSchema>;

export async function createStockItem(actor: ActorContext, input: StockItemInput) {
  authorize(actor, PERMISSIONS.YARD_MANAGE);
  const tenantId = actor.tenantId!;
  const parsed = stockItemInputSchema.parse(input);
  const reference = await nextReference(tenantId, "STOCK");
  const item = await prisma.stockItem.create({
    data: {
      tenantId,
      reference,
      qrToken: newToken(),
      category: parsed.category,
      name: parsed.name,
      unit: parsed.unit || null,
      currentQuantity: parsed.currentQuantity,
      minimumQuantity: parsed.minimumQuantity,
      purchaseValue: parsed.purchaseValue ?? null,
      replacementCost: parsed.replacementCost ?? null,
      supplierId: parsed.supplierId || null,
      location: parsed.location || null,
    },
  });
  if (parsed.currentQuantity > 0) {
    await prisma.stockMovement.create({
      data: { tenantId, stockItemId: item.id, type: "RECEIPT", quantity: parsed.currentQuantity, reason: "Opening stock", actorUserId: actor.userId },
    });
  }
  await recordAudit({ action: "stock.created", tenantId, actorId: actor.userId, targetType: "STOCK", targetId: item.id });
  return item;
}

export interface StockRow {
  id: string;
  reference: string;
  category: StockCategory;
  name: string;
  unit: string | null;
  currentQuantity: number;
  allocatedQuantity: number;
  damagedQuantity: number;
  repairQuantity: number;
  availableQuantity: number;
  minimumQuantity: number;
  lowStock: boolean;
  replacementCost: number | null;
  location: string | null;
}

function toRow(i: {
  id: string; reference: string; category: StockCategory; name: string; unit: string | null;
  currentQuantity: unknown; allocatedQuantity: unknown; damagedQuantity: unknown; repairQuantity: unknown;
  minimumQuantity: unknown; replacementCost: unknown; location: string | null;
}): StockRow {
  const buckets: Buckets = {
    currentQuantity: Number(i.currentQuantity),
    allocatedQuantity: Number(i.allocatedQuantity),
    damagedQuantity: Number(i.damagedQuantity),
    repairQuantity: Number(i.repairQuantity),
  };
  const available = availableOf(buckets);
  const minimum = Number(i.minimumQuantity);
  return {
    id: i.id, reference: i.reference, category: i.category, name: i.name, unit: i.unit,
    ...buckets, availableQuantity: available, minimumQuantity: minimum,
    lowStock: available <= minimum && minimum > 0,
    replacementCost: i.replacementCost == null ? null : Number(i.replacementCost),
    location: i.location,
  };
}

export async function listStock(actor: ActorContext, opts: { search?: string; category?: StockCategory } = {}) {
  authorize(actor, PERMISSIONS.JOB_VIEW);
  const db = forTenant(actor.tenantId!);
  const items = await db.stockItem.findMany({
    where: {
      ...(opts.category ? { category: opts.category } : {}),
      ...(opts.search ? { OR: [{ name: { contains: opts.search, mode: "insensitive" } }, { reference: { contains: opts.search, mode: "insensitive" } }] } : {}),
    },
    orderBy: [{ category: "asc" }, { name: "asc" }],
  });
  return items.map(toRow);
}

export async function getStockItem(actor: ActorContext, id: string) {
  authorize(actor, PERMISSIONS.JOB_VIEW);
  const db = forTenant(actor.tenantId!);
  const item = await db.stockItem.findUnique({
    where: { id },
    include: {
      supplier: { select: { name: true } },
      movements: { orderBy: { createdAt: "desc" }, take: 30 },
    },
  });
  if (!item) return null;
  return { item, row: toRow(item) };
}

export async function lowStockItems(actor: ActorContext) {
  const rows = await listStock(actor);
  return rows.filter((r) => r.lowStock);
}

export async function damagedAndRepairItems(actor: ActorContext) {
  const rows = await listStock(actor);
  return {
    damaged: rows.filter((r) => r.damagedQuantity > 0),
    repair: rows.filter((r) => r.repairQuantity > 0),
  };
}

/** Manual stock adjustment (receipt, damage, repair, write-off, correction). */
export async function adjustStock(
  actor: ActorContext,
  stockItemId: string,
  type: StockMovementType,
  quantity: number,
  reason?: string,
) {
  authorize(actor, PERMISSIONS.YARD_MANAGE);
  const tenantId = actor.tenantId!;
  const item = await prisma.$transaction((tx) =>
    applyMovement(tx, { tenantId, stockItemId, type, quantity, reason, actorUserId: actor.userId }),
  );
  await recordAudit({ action: "stock.adjusted", tenantId, actorId: actor.userId, targetType: "STOCK", targetId: stockItemId, metadata: { type, quantity } });
  return item;
}
