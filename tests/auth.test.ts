/**
 * Authentication tests: password hashing, login success/failure, session
 * creation + validation + revocation, and actor resolution with roles.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/server/db/client";
import { hashPassword, verifyPassword } from "@/server/auth/password";
import { login, LoginError } from "@/server/auth/login";
import {
  createSession,
  resolveSession,
  revokeSession,
} from "@/server/auth/session";
import { resolveActor } from "@/server/auth/actor";
import {
  createTestTenant,
  createTestUser,
  destroyTestTenant,
  type TestTenant,
  type TestUser,
} from "./helpers";

let tenant: TestTenant;
let user: TestUser;

beforeAll(async () => {
  tenant = await createTestTenant("Auth Co");
  user = await createTestUser({
    tenantId: tenant.tenantId,
    roles: ["OFFICE_ADMINISTRATOR"],
  });
});

afterAll(async () => {
  await destroyTestTenant(tenant.tenantId);
  await prisma.$disconnect();
});

describe("password hashing", () => {
  it("hashes and verifies correctly", async () => {
    const hash = await hashPassword("s3cret-pw");
    expect(hash).not.toBe("s3cret-pw");
    expect(await verifyPassword("s3cret-pw", hash)).toBe(true);
    expect(await verifyPassword("wrong", hash)).toBe(false);
  });
});

describe("login", () => {
  it("succeeds with correct credentials and sets an active tenant", async () => {
    const result = await login({ email: user.email, password: user.password });
    expect(result.userId).toBe(user.userId);
    expect(result.activeTenantId).toBe(tenant.tenantId);
    expect(result.token).toBeTruthy();
  });

  it("rejects an incorrect password", async () => {
    await expect(
      login({ email: user.email, password: "not-the-password" }),
    ).rejects.toBeInstanceOf(LoginError);
  });

  it("rejects an unknown email", async () => {
    await expect(
      login({ email: "nobody@test.local", password: "whatever" }),
    ).rejects.toBeInstanceOf(LoginError);
  });

  it("writes an audit event on successful login", async () => {
    await login({ email: user.email, password: user.password });
    const event = await prisma.auditEvent.findFirst({
      where: { actorId: user.userId, action: "auth.login.success" },
      orderBy: { createdAt: "desc" },
    });
    expect(event).not.toBeNull();
    expect(event?.tenantId).toBe(tenant.tenantId);
  });
});

describe("sessions", () => {
  it("creates, resolves, and revokes a session", async () => {
    const { token } = await createSession({
      userId: user.userId,
      activeTenantId: tenant.tenantId,
    });

    const resolved = await resolveSession(token);
    expect(resolved).not.toBeNull();
    expect(resolved?.userId).toBe(user.userId);
    expect(resolved?.activeTenantId).toBe(tenant.tenantId);

    await revokeSession(resolved!.sessionId);
    expect(await resolveSession(token)).toBeNull();
  });

  it("rejects a tampered/invalid token", async () => {
    expect(await resolveSession("not-a-real-token")).toBeNull();
    expect(await resolveSession(undefined)).toBeNull();
  });
});

describe("actor resolution", () => {
  it("resolves roles for the active tenant", async () => {
    const { token } = await createSession({
      userId: user.userId,
      activeTenantId: tenant.tenantId,
    });
    const session = await resolveSession(token);
    const actor = await resolveActor(session!);
    expect(actor).not.toBeNull();
    expect(actor?.roles).toContain("OFFICE_ADMINISTRATOR");
    expect(actor?.tenantId).toBe(tenant.tenantId);
    expect(actor?.tenantName).toContain("Auth Co");
  });
});
