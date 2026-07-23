/**
 * Tenant isolation is the single most important security property of
 * ScaffoldOS. These tests prove that the tenant-scoped client cannot read,
 * update, or delete another tenant's data — even when a caller deliberately
 * tries to reach across the boundary.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { forTenant, prisma } from "@/server/db/client";
import {
  createTestTenant,
  createTestUser,
  destroyTestTenant,
  type TestTenant,
} from "./helpers";

let tenantA: TestTenant;
let tenantB: TestTenant;

beforeAll(async () => {
  tenantA = await createTestTenant("Alpha Scaffolding");
  tenantB = await createTestTenant("Beta Access");
  // Each tenant gets a member so there is tenant-owned data to isolate.
  await createTestUser({ tenantId: tenantA.tenantId, roles: ["COMPANY_OWNER"] });
  await createTestUser({ tenantId: tenantB.tenantId, roles: ["COMPANY_OWNER"] });
});

afterAll(async () => {
  await destroyTestTenant(tenantA.tenantId);
  await destroyTestTenant(tenantB.tenantId);
  await prisma.$disconnect();
});

describe("tenant isolation", () => {
  it("findMany only returns the active tenant's rows", async () => {
    const dbA = forTenant(tenantA.tenantId);
    const rows = await dbA.membership.findMany();
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.tenantId === tenantA.tenantId)).toBe(true);
  });

  it("cannot escape the boundary via a crafted where clause", async () => {
    const dbA = forTenant(tenantA.tenantId);
    // Explicitly ask for tenant B's rows through tenant A's client.
    const rows = await dbA.membership.findMany({
      where: { tenantId: tenantB.tenantId },
    });
    expect(rows).toHaveLength(0);
  });

  it("count is scoped to the active tenant", async () => {
    const dbA = forTenant(tenantA.tenantId);
    const dbB = forTenant(tenantB.tenantId);
    const [countA, countB] = await Promise.all([
      dbA.membership.count(),
      dbB.membership.count(),
    ]);
    // Global (unscoped) count must be >= each scoped count.
    const total = await prisma.membership.count();
    expect(countA).toBeGreaterThan(0);
    expect(countB).toBeGreaterThan(0);
    expect(total).toBeGreaterThanOrEqual(countA + countB);
  });

  it("findUnique returns null for another tenant's row", async () => {
    const bMembership = await prisma.membership.findFirst({
      where: { tenantId: tenantB.tenantId },
    });
    expect(bMembership).not.toBeNull();

    const dbA = forTenant(tenantA.tenantId);
    const leaked = await dbA.membership.findUnique({
      where: { id: bMembership!.id },
    });
    expect(leaked).toBeNull();
  });

  it("create automatically stamps the active tenantId", async () => {
    const dbA = forTenant(tenantA.tenantId);
    const event = await dbA.auditEvent.create({
      data: { action: "test.event" },
    });
    expect(event.tenantId).toBe(tenantA.tenantId);
    await prisma.auditEvent.delete({ where: { id: event.id } });
  });

  it("updateMany cannot modify another tenant's rows", async () => {
    const dbA = forTenant(tenantA.tenantId);
    const result = await dbA.membership.updateMany({
      where: { tenantId: tenantB.tenantId },
      data: { status: "SUSPENDED" },
    });
    expect(result.count).toBe(0);

    // Confirm tenant B's data is untouched.
    const bStill = await prisma.membership.findFirst({
      where: { tenantId: tenantB.tenantId },
    });
    expect(bStill?.status).toBe("ACTIVE");
  });
});
