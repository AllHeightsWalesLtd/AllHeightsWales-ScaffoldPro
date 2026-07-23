/**
 * Phase 5 operations-intelligence workflow, end to end:
 *
 *   Estimate → Quote → Job → Materials Reserved (on schedule) →
 *   Load Sheet Created → Vehicle Assigned → Crew Assigned → Materials Loaded →
 *   Job Complete → Materials Returned → Inventory Updated → Profit Calculated →
 *   Fleet Updated → Compliance Updated
 *
 * Plus inventory ledger integrity, procurement receipt, forecasting, and RBAC.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma, forTenant } from "@/server/db/client";
import type { ActorContext } from "@/server/rbac/authorize";
import { AuthorizationError } from "@/server/rbac/authorize";
import { createLead, convertLeadToCustomer } from "@/server/commercial/leads";
import { createEstimate } from "@/server/estimator/estimates";
import { createQuoteFromEstimate, sendQuote, acceptQuote, getQuote } from "@/server/quotes/quotes";
import { createEmployee } from "@/server/workforce/employees";
import { createVehicle, logFuel } from "@/server/fleet/vehicles";
import { scheduleJob, allocateCrew, allocateVehicle, completeJob, setJobStatus } from "@/server/jobs/operations";
import { clockIn, clockOut, correctAttendance } from "@/server/attendance/attendance";
import { createStockItem, availableOf, adjustStock, getStockItem } from "@/server/inventory/inventory";
import { addJobStockMaterial } from "@/server/inventory/reservations";
import { createLoadSheet, markLoaded, returnLoadSheet, getLoadSheet } from "@/server/inventory/loadsheets";
import { createSupplier, createPurchaseOrder, receivePurchaseOrder } from "@/server/inventory/procurement";
import { materialForecast } from "@/server/inventory/forecasting";
import { computeJobProfit } from "@/server/jobs/profitability";
import { createTestTenant, createTestUser, destroyTestTenant, type TestTenant } from "./helpers";

let tenant: TestTenant;
let owner: ActorContext;

async function actorFor(tenantId: string, roles: ActorContext["roles"]): Promise<ActorContext> {
  const u = await createTestUser({ tenantId, roles });
  return { userId: u.userId, tenantId, roles, isPlatformAdmin: false };
}

beforeAll(async () => {
  tenant = await createTestTenant("Intel Co");
  owner = await actorFor(tenant.tenantId, ["COMPANY_OWNER"]);
});

afterAll(async () => {
  await destroyTestTenant(tenant.tenantId);
  await prisma.$disconnect();
});

describe("operations intelligence workflow", () => {
  it("runs estimate → job → reserve → load → return → inventory → profit", async () => {
    // Stock: 100 standards available.
    const standards = await createStockItem(owner, {
      category: "STANDARD", name: "Standard 3.0m", unit: "each",
      currentQuantity: 100, minimumQuantity: 20, replacementCost: 15,
    });
    expect(availableOf({ currentQuantity: 100, allocatedQuantity: 0, damagedQuantity: 0, repairQuantity: 0 })).toBe(100);

    // Commercial chain → job with estimate.
    const lead = await createLead(owner, { title: "Intel job", source: "PHONE" });
    const customer = await convertLeadToCustomer(owner, lead.id);
    const estimate = await createEstimate(owner, {
      customerId: customer.id,
      input: { lengthMetres: 20, numberOfLifts: 3, costs: { labour: 150, materials: 50, transport: 0, supplier: 0, permits: 0, design: 0, other: 0 } } as never,
    });
    const quote = await createQuoteFromEstimate(owner, { estimateId: estimate.id, customerId: customer.id, scope: "Erect scaffold" });
    await sendQuote(owner, quote.id);
    const fresh = await getQuote(owner, quote.id);
    const { jobId } = await acceptQuote(fresh!.publicToken, { signerName: "S", signatureData: "sig" });

    // Resources: worker + vehicle.
    const worker = await createEmployee(owner, { firstName: "Ivy", lastName: "Intel", jobRole: "Scaffolder", hourlyRate: 20 } as never);
    const vehicle = await createVehicle(owner, { registration: "IN01 TEL" });

    // Link 40 standards to the job, then schedule → auto-reserve.
    await addJobStockMaterial(owner, jobId, { stockItemId: standards.id, quantity: 40 });
    await scheduleJob(owner, jobId, { scheduledStart: new Date(), scheduledEnd: new Date(Date.now() + 3 * 86400_000) } as never);

    // Inventory now shows 40 allocated, 60 available.
    let stock = await getStockItem(owner, standards.id);
    expect(stock?.row.allocatedQuantity).toBe(40);
    expect(stock?.row.availableQuantity).toBe(60);

    // Allocate crew + vehicle.
    await allocateCrew(owner, jobId, [worker.id]);
    await allocateVehicle(owner, jobId, vehicle.id);

    // Load sheet from reserved materials → loaded.
    const sheet = await createLoadSheet(owner, jobId, { vehicleId: vehicle.id, driverEmployeeId: worker.id });
    await markLoaded(owner, sheet.id);
    const loaded = await getLoadSheet(owner, sheet.id);
    expect(loaded?.status).toBe("ON_SITE");
    expect(loaded?.lines[0] && Number(loaded.lines[0].quantity)).toBe(40);

    // Attendance + fuel (for profit).
    const att = await clockIn(owner, { employeeId: worker.id, jobId });
    await clockOut(owner, att.id);
    await correctAttendance(owner, att.id, {
      clockInAt: new Date("2026-03-01T08:00:00Z"), clockOutAt: new Date("2026-03-01T16:00:00Z"), note: "8h",
    } as never);
    await logFuel(owner, vehicle.id, { cost: 60, jobId });

    // Complete job, then return materials: 36 good, 3 damaged, 1 missing.
    await completeJob(owner, jobId);
    const lineId = loaded!.lines[0]!.id;
    await returnLoadSheet(owner, sheet.id, [
      { lineId, returnedQuantity: 36, damagedQuantity: 3, missingQuantity: 1 },
    ]);

    // Inventory updated: 60 back to available + 36 returned = 96 available;
    // 3 damaged; current 99 (1 written off).
    stock = await getStockItem(owner, standards.id);
    expect(stock?.row.currentQuantity).toBe(99);
    expect(stock?.row.damagedQuantity).toBe(3);
    expect(stock?.row.allocatedQuantity).toBe(0);
    expect(stock?.row.availableQuantity).toBe(96);

    // Profit calculated from real data.
    const profit = await computeJobProfit(owner, jobId);
    // labour 8h × £20 = 160; fuel 60; material loss (3 damaged + 1 missing) × £15 = 60.
    expect(profit.labourCost).toBe(160);
    expect(profit.fuelCost).toBe(60);
    expect(profit.materialCost).toBe(60);
    expect(profit.actualCost).toBe(280);
    expect(profit.revenue).toBe(500);
    expect(profit.actualProfit).toBe(220);

    // Ledger integrity: movements recorded for the whole lifecycle.
    const movements = await forTenant(tenant.tenantId).stockMovement.findMany({ where: { stockItemId: standards.id } });
    const types = movements.map((m) => m.type);
    expect(types).toEqual(expect.arrayContaining(["RECEIPT", "RESERVE", "LOAD", "RETURN", "DAMAGE", "WRITE_OFF"]));

    // Dismantle releases any remaining reservation (none left here, but no throw).
    await setJobStatus(owner, jobId, "DISMANTLED");
  });

  it("receiving a purchase order increases stock via the ledger", async () => {
    const item = await createStockItem(owner, { category: "BOARD", name: "Board 3.9m", currentQuantity: 10 });
    const supplier = await createSupplier(owner, { name: "SGB Supplies" });
    const po = await createPurchaseOrder(owner, {
      supplierId: supplier.id,
      lines: [{ stockItemId: item.id, description: "Board 3.9m", quantity: 50, unitCost: 8 }],
    });
    await receivePurchaseOrder(owner, po.id);
    const stock = await getStockItem(owner, item.id);
    expect(stock?.row.currentQuantity).toBe(60);
  });

  it("forecasts shortages from upcoming demand", async () => {
    const scarce = await createStockItem(owner, { category: "FITTING", name: "Double coupler", currentQuantity: 5, minimumQuantity: 0, replacementCost: 3 });
    const lead = await createLead(owner, { title: "Forecast job", source: "OTHER" });
    const customer = await convertLeadToCustomer(owner, lead.id);
    const estimate = await createEstimate(owner, { customerId: customer.id, input: { lengthMetres: 10, numberOfLifts: 2 } as never });
    const quote = await createQuoteFromEstimate(owner, { estimateId: estimate.id, customerId: customer.id, scope: "x" });
    await sendQuote(owner, quote.id);
    const fresh = await getQuote(owner, quote.id);
    const { jobId } = await acceptQuote(fresh!.publicToken, { signerName: "S", signatureData: "s" });
    await addJobStockMaterial(owner, jobId, { stockItemId: scarce.id, quantity: 20 });
    // Schedule reserves what's available (5); 15 remains as unmet demand.
    await scheduleJob(owner, jobId, { scheduledStart: new Date(), scheduledEnd: new Date(Date.now() + 86400_000) } as never);

    const forecast = await materialForecast(owner);
    const line = forecast.find((f) => f.stockItemId === scarce.id);
    expect(line).toBeDefined();
    expect(line!.projectedShortfall).toBeGreaterThan(0);
    expect(line!.recommendedPurchase).toBe(line!.projectedShortfall);
  });

  it("denies stock management without yard permission", async () => {
    const labourer = await actorFor(tenant.tenantId, ["LABOURER"]);
    await expect(
      createStockItem(labourer, { category: "TUBE", name: "Tube", currentQuantity: 1 }),
    ).rejects.toBeInstanceOf(AuthorizationError);
  });
});
