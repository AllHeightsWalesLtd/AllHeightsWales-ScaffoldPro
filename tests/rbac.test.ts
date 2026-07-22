/**
 * RBAC boundary tests. Prove that permissions map to roles as specified in the
 * brief — in particular that a Scaffolder cannot see Owner-only company data,
 * and that a Supervisor cannot see finances by default.
 */

import { describe, expect, it } from "vitest";
import {
  authorize,
  AuthorizationError,
  hasPermission,
  type ActorContext,
} from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";

function actor(roles: ActorContext["roles"], platform = false): ActorContext {
  return {
    userId: "u",
    tenantId: "t",
    roles,
    isPlatformAdmin: platform,
  };
}

describe("RBAC", () => {
  it("owner can view all company data and finances", () => {
    const owner = actor(["COMPANY_OWNER"]);
    expect(hasPermission(owner, PERMISSIONS.COMPANY_VIEW_ALL)).toBe(true);
    expect(hasPermission(owner, PERMISSIONS.FINANCE_VIEW)).toBe(true);
    expect(hasPermission(owner, PERMISSIONS.SAFETY_APPROVE)).toBe(true);
  });

  it("scaffolder cannot see owner-only company data", () => {
    const scaffolder = actor(["SCAFFOLDER"]);
    expect(hasPermission(scaffolder, PERMISSIONS.COMPANY_VIEW_ALL)).toBe(false);
    expect(hasPermission(scaffolder, PERMISSIONS.FINANCE_VIEW)).toBe(false);
    // But can do self-service and see assigned jobs.
    expect(hasPermission(scaffolder, PERMISSIONS.SELF_SERVICE)).toBe(true);
    expect(hasPermission(scaffolder, PERMISSIONS.JOB_VIEW_ASSIGNED)).toBe(true);
  });

  it("supervisor cannot see finances by default", () => {
    const supervisor = actor(["SUPERVISOR"]);
    expect(hasPermission(supervisor, PERMISSIONS.FINANCE_VIEW)).toBe(false);
    // Supervisors manage jobs and safety for their team.
    expect(hasPermission(supervisor, PERMISSIONS.JOB_MANAGE)).toBe(true);
    expect(hasPermission(supervisor, PERMISSIONS.SAFETY_MANAGE)).toBe(true);
  });

  it("customer only has the customer portal permission", () => {
    const customer = actor(["CUSTOMER"]);
    expect(hasPermission(customer, PERMISSIONS.CUSTOMER_PORTAL)).toBe(true);
    expect(hasPermission(customer, PERMISSIONS.JOB_VIEW)).toBe(false);
    expect(hasPermission(customer, PERMISSIONS.COMPANY_VIEW_ALL)).toBe(false);
  });

  it("only H&S manager / owner can approve safety records", () => {
    expect(hasPermission(actor(["HEALTH_SAFETY_MANAGER"]), PERMISSIONS.SAFETY_APPROVE)).toBe(true);
    expect(hasPermission(actor(["COMPANY_OWNER"]), PERMISSIONS.SAFETY_APPROVE)).toBe(true);
    expect(hasPermission(actor(["SUPERVISOR"]), PERMISSIONS.SAFETY_APPROVE)).toBe(false);
    expect(hasPermission(actor(["OFFICE_ADMINISTRATOR"]), PERMISSIONS.SAFETY_APPROVE)).toBe(false);
  });

  it("platform admin bypasses tenant permission checks", () => {
    const admin = actor([], true);
    expect(hasPermission(admin, PERMISSIONS.FINANCE_MANAGE)).toBe(true);
    expect(hasPermission(admin, PERMISSIONS.PLATFORM_ADMIN)).toBe(true);
  });

  it("authorize() throws AuthorizationError when permission is missing", () => {
    const labourer = actor(["LABOURER"]);
    expect(() => authorize(labourer, PERMISSIONS.FINANCE_VIEW)).toThrow(
      AuthorizationError,
    );
    // And does not throw when the permission is held.
    expect(() => authorize(labourer, PERMISSIONS.SELF_SERVICE)).not.toThrow();
  });

  it("combines permissions across multiple roles", () => {
    const dual = actor(["SUPERVISOR", "PAYROLL_ACCOUNTS"]);
    // Supervisor gives job management; payroll adds finance.
    expect(hasPermission(dual, PERMISSIONS.JOB_MANAGE)).toBe(true);
    expect(hasPermission(dual, PERMISSIONS.FINANCE_VIEW)).toBe(true);
  });
});
