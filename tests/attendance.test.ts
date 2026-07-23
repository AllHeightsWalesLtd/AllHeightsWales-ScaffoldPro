/**
 * Attendance unit + integration tests: net-hours calculation (with breaks),
 * manual correction auditing, and payroll export aggregation.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/server/db/client";
import type { ActorContext } from "@/server/rbac/authorize";
import { createEmployee } from "@/server/workforce/employees";
import {
  clockIn,
  clockOut,
  correctAttendance,
  workedMinutes,
  payrollExport,
} from "@/server/attendance/attendance";
import {
  createTestTenant,
  createTestUser,
  destroyTestTenant,
  type TestTenant,
} from "./helpers";

let tenant: TestTenant;
let owner: ActorContext;

beforeAll(async () => {
  tenant = await createTestTenant("Pay Co");
  const u = await createTestUser({ tenantId: tenant.tenantId, roles: ["COMPANY_OWNER"] });
  owner = { userId: u.userId, tenantId: tenant.tenantId, roles: ["COMPANY_OWNER"], isPlatformAdmin: false };
});

afterAll(async () => {
  await destroyTestTenant(tenant.tenantId);
  await prisma.$disconnect();
});

describe("workedMinutes", () => {
  it("subtracts completed breaks from gross time", () => {
    const clockInAt = new Date("2026-01-01T08:00:00Z");
    const clockOutAt = new Date("2026-01-01T16:00:00Z"); // 8h gross
    const breaks = [
      { startAt: new Date("2026-01-01T12:00:00Z"), endAt: new Date("2026-01-01T12:30:00Z") }, // 30m
    ];
    expect(workedMinutes({ clockInAt, clockOutAt, breaks })).toBe(450); // 7.5h
  });

  it("returns 0 while still clocked in", () => {
    expect(
      workedMinutes({ clockInAt: new Date(), clockOutAt: null, breaks: [] }),
    ).toBe(0);
  });
});

describe("manual correction", () => {
  it("records the correction with an audit trail", async () => {
    const emp = await createEmployee(owner, { firstName: "Cora", lastName: "Rect", jobRole: "Scaffolder" });
    const rec = await clockIn(owner, { employeeId: emp.id });
    const corrected = await correctAttendance(owner, rec.id, {
      clockInAt: new Date("2026-01-02T07:00:00Z"),
      clockOutAt: new Date("2026-01-02T15:00:00Z"),
      note: "Forgot to clock out",
    } as never);
    expect(corrected.manualCorrection).toBe(true);
    expect(corrected.correctedByUserId).toBe(owner.userId);

    const audit = await prisma.auditEvent.findFirst({
      where: { tenantId: tenant.tenantId, action: "attendance.corrected", targetId: emp.id },
    });
    expect(audit).not.toBeNull();
  });
});

describe("payroll export", () => {
  it("aggregates net hours per employee", async () => {
    const emp = await createEmployee(owner, { firstName: "Pat", lastName: "Roll", jobRole: "Scaffolder" });
    const rec = await clockIn(owner, { employeeId: emp.id });
    await clockOut(owner, rec.id);
    // Correct to a known 8h shift so the total is deterministic.
    await correctAttendance(owner, rec.id, {
      clockInAt: new Date("2026-03-01T08:00:00Z"),
      clockOutAt: new Date("2026-03-01T16:00:00Z"),
      note: "Set known hours",
    } as never);

    const rows = await payrollExport(
      owner,
      new Date("2026-03-01T00:00:00Z"),
      new Date("2026-03-02T00:00:00Z"),
    );
    const row = rows.find((r) => r.reference === emp.reference);
    expect(row).toBeDefined();
    expect(row!.hours).toBe(8);
    expect(row!.shifts).toBe(1);
  });
});
