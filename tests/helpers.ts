/**
 * Test helpers: create isolated tenants/users and clean them up. Every fixture
 * is namespaced with a unique run id so tests never collide with seed data.
 */

import { randomUUID } from "node:crypto";
import { prisma } from "@/server/db/client";
import { hashPassword } from "@/server/auth/password";
import type { RoleKey } from "@/server/rbac/roles";

export function uid(): string {
  return randomUUID().slice(0, 8);
}

export interface TestTenant {
  tenantId: string;
  slug: string;
}

export async function createTestTenant(name = "Test Co"): Promise<TestTenant> {
  const slug = `test-${uid()}`;
  const tenant = await prisma.tenant.create({
    data: { name: `${name} ${slug}`, slug, status: "ACTIVE" },
  });
  return { tenantId: tenant.id, slug };
}

export interface TestUser {
  userId: string;
  email: string;
  password: string;
  membershipId: string;
}

export async function createTestUser(params: {
  tenantId: string;
  roles: RoleKey[];
  password?: string;
}): Promise<TestUser> {
  const email = `user-${uid()}@test.local`;
  const password = params.password ?? "Password123!";
  const passwordHash = await hashPassword(password);

  const user = await prisma.user.create({
    data: { email, fullName: "Test User", passwordHash },
  });

  const membership = await prisma.membership.create({
    data: {
      tenantId: params.tenantId,
      userId: user.id,
      status: "ACTIVE",
      roles: { create: params.roles.map((roleKey) => ({ roleKey })) },
    },
  });

  return { userId: user.id, email, password, membershipId: membership.id };
}

/** Remove everything created for a tenant (roles/memberships cascade). */
export async function destroyTestTenant(tenantId: string): Promise<void> {
  const memberships = await prisma.membership.findMany({
    where: { tenantId },
    select: { userId: true },
  });
  await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined);
  // Users are global; delete the ones created purely for this tenant.
  for (const m of memberships) {
    await prisma.user.delete({ where: { id: m.userId } }).catch(() => undefined);
  }
}
