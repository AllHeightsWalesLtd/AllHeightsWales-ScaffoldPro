/**
 * Procurement: suppliers, purchase orders, and deliveries. Receiving a PO line
 * increments inventory through the movement ledger (RECEIPT).
 */

import { z } from "zod";
import { PurchaseOrderStatus } from "@prisma/client";
import { forTenant, prisma } from "@/server/db/client";
import { authorize, type ActorContext } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { recordAudit } from "@/server/audit/log";
import { nextReference } from "@/server/commercial/references";
import { applyMovement } from "./inventory";

// --- Suppliers ---

export const supplierInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  contactName: z.string().trim().optional(),
  email: z.string().trim().email().optional().or(z.literal("")),
  phone: z.string().trim().optional(),
});
export type SupplierInput = z.input<typeof supplierInputSchema>;

export async function createSupplier(actor: ActorContext, input: SupplierInput) {
  authorize(actor, PERMISSIONS.YARD_MANAGE);
  const tenantId = actor.tenantId!;
  const parsed = supplierInputSchema.parse(input);
  const reference = await nextReference(tenantId, "SUPPLIER");
  const db = forTenant(tenantId);
  const supplier = await db.supplier.create({
    data: { tenantId, reference, name: parsed.name, contactName: parsed.contactName || null, email: parsed.email || null, phone: parsed.phone || null },
  });
  await recordAudit({ action: "supplier.created", tenantId, actorId: actor.userId, targetType: "SUPPLIER", targetId: supplier.id });
  return supplier;
}

export async function listSuppliers(actor: ActorContext) {
  authorize(actor, PERMISSIONS.JOB_VIEW);
  const db = forTenant(actor.tenantId!);
  return db.supplier.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { purchaseOrders: true } } } });
}

// --- Purchase orders ---

export const poLineSchema = z.object({
  stockItemId: z.string().optional(),
  description: z.string().trim().min(1),
  quantity: z.number().positive(),
  unitCost: z.number().nonnegative().default(0),
});

export const createPoSchema = z.object({
  supplierId: z.string().min(1),
  expectedDate: z.coerce.date().optional(),
  notes: z.string().trim().optional(),
  lines: z.array(poLineSchema).min(1, "Add at least one line"),
});
export type CreatePoInput = z.input<typeof createPoSchema>;

export async function createPurchaseOrder(actor: ActorContext, input: CreatePoInput) {
  authorize(actor, PERMISSIONS.YARD_MANAGE);
  const tenantId = actor.tenantId!;
  const parsed = createPoSchema.parse(input);
  const reference = await nextReference(tenantId, "PO");
  const po = await prisma.$transaction(async (tx) => {
    const created = await tx.purchaseOrder.create({
      data: {
        tenantId, reference, supplierId: parsed.supplierId,
        expectedDate: parsed.expectedDate ?? null, notes: parsed.notes || null,
        status: PurchaseOrderStatus.DRAFT, createdByUserId: actor.userId,
      },
    });
    for (const l of parsed.lines) {
      await tx.purchaseOrderLine.create({
        data: { tenantId, purchaseOrderId: created.id, stockItemId: l.stockItemId || null, description: l.description, quantity: l.quantity, unitCost: l.unitCost ?? 0 },
      });
    }
    return created;
  });
  await recordAudit({ action: "po.created", tenantId, actorId: actor.userId, targetType: "PO", targetId: po.id });
  return po;
}

export async function markPoSent(actor: ActorContext, poId: string) {
  authorize(actor, PERMISSIONS.YARD_MANAGE);
  const db = forTenant(actor.tenantId!);
  return db.purchaseOrder.update({ where: { id: poId }, data: { status: PurchaseOrderStatus.SENT } });
}

/** Receive a delivery: increment stock for each line with a stock item. */
export async function receivePurchaseOrder(actor: ActorContext, poId: string) {
  authorize(actor, PERMISSIONS.YARD_MANAGE);
  const tenantId = actor.tenantId!;
  const po = await prisma.purchaseOrder.findFirst({ where: { id: poId, tenantId }, include: { lines: true } });
  if (!po) throw new Error("Purchase order not found");

  await prisma.$transaction(async (tx) => {
    for (const line of po.lines) {
      const outstanding = Number(line.quantity) - Number(line.receivedQuantity);
      if (outstanding <= 0) continue;
      if (line.stockItemId) {
        await applyMovement(tx, { tenantId, stockItemId: line.stockItemId, type: "RECEIPT", quantity: outstanding, reason: `PO ${po.reference}`, actorUserId: actor.userId });
      }
      await tx.purchaseOrderLine.update({ where: { id: line.id }, data: { receivedQuantity: line.quantity } });
    }
    await tx.purchaseOrder.update({ where: { id: po.id }, data: { status: PurchaseOrderStatus.RECEIVED } });
  });
  await recordAudit({ action: "po.received", tenantId, actorId: actor.userId, targetType: "PO", targetId: po.id });
  return { received: true };
}

export async function listPurchaseOrders(actor: ActorContext) {
  authorize(actor, PERMISSIONS.JOB_VIEW);
  const db = forTenant(actor.tenantId!);
  return db.purchaseOrder.findMany({
    orderBy: { createdAt: "desc" },
    include: { supplier: { select: { name: true } }, lines: { select: { quantity: true, unitCost: true } } },
  });
}

export async function getPurchaseOrder(actor: ActorContext, id: string) {
  authorize(actor, PERMISSIONS.JOB_VIEW);
  const db = forTenant(actor.tenantId!);
  return db.purchaseOrder.findUnique({
    where: { id },
    include: { supplier: true, lines: { include: { stockItem: { select: { name: true } } } } },
  });
}
