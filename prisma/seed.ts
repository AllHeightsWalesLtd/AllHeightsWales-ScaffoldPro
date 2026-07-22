/**
 * Seed data for Phase 1.
 *
 * Creates:
 *   - A platform super admin (ScaffoldOS staff).
 *   - The first tenant: All Heights Wales Ltd.
 *   - One representative user per key role so RBAC can be exercised end to end.
 *
 * All demo users share the password below — for local development only.
 */

import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { ROLE_LABELS, type RoleKey } from "../src/server/rbac/roles";

const prisma = new PrismaClient();

const DEV_PASSWORD = "Password123!";

async function hash(p: string) {
  return bcrypt.hash(p, 12);
}

/** Users seeded into All Heights Wales, one per representative role. */
const TENANT_USERS: { email: string; fullName: string; role: RoleKey }[] = [
  { email: "owner@allheightswales.co.uk", fullName: "Company Owner", role: "COMPANY_OWNER" },
  { email: "md@allheightswales.co.uk", fullName: "Managing Director", role: "MANAGING_DIRECTOR" },
  { email: "hs@allheightswales.co.uk", fullName: "Health & Safety Manager", role: "HEALTH_SAFETY_MANAGER" },
  { email: "office@allheightswales.co.uk", fullName: "Office Administrator", role: "OFFICE_ADMINISTRATOR" },
  { email: "accounts@allheightswales.co.uk", fullName: "Payroll / Accounts", role: "PAYROLL_ACCOUNTS" },
  { email: "supervisor@allheightswales.co.uk", fullName: "Site Supervisor", role: "SUPERVISOR" },
  { email: "scaffolder@allheightswales.co.uk", fullName: "Scaffolder", role: "SCAFFOLDER" },
  { email: "labourer@allheightswales.co.uk", fullName: "Labourer", role: "LABOURER" },
  { email: "customer@example.com", fullName: "Customer Contact", role: "CUSTOMER" },
];

async function main() {
  const passwordHash = await hash(DEV_PASSWORD);

  // --- Platform super admin ---
  await prisma.user.upsert({
    where: { email: "admin@scaffoldos.app" },
    update: {},
    create: {
      email: "admin@scaffoldos.app",
      fullName: "ScaffoldOS Super Admin",
      passwordHash,
      isPlatformAdmin: true,
    },
  });

  // --- First tenant ---
  const tenant = await prisma.tenant.upsert({
    where: { slug: "all-heights-wales" },
    update: {},
    create: {
      name: "All Heights Wales Ltd",
      slug: "all-heights-wales",
      status: "ACTIVE",
    },
  });

  // --- Tenant users + memberships + roles ---
  for (const u of TENANT_USERS) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: { fullName: u.fullName },
      create: { email: u.email, fullName: u.fullName, passwordHash },
    });

    const membership = await prisma.membership.upsert({
      where: { tenantId_userId: { tenantId: tenant.id, userId: user.id } },
      update: {},
      create: { tenantId: tenant.id, userId: user.id, status: "ACTIVE" },
    });

    await prisma.membershipRole.upsert({
      where: {
        membershipId_roleKey: {
          membershipId: membership.id,
          roleKey: u.role,
        },
      },
      update: {},
      create: { membershipId: membership.id, roleKey: u.role },
    });
  }

  console.log("Seed complete.");
  console.log(`Tenant: ${tenant.name} (${tenant.slug})`);
  console.log(`Users: ${TENANT_USERS.length + 1} (password: ${DEV_PASSWORD})`);
  console.log("Roles seeded:", TENANT_USERS.map((u) => ROLE_LABELS[u.role]).join(", "));
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
