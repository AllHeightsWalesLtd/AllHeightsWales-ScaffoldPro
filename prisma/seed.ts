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

import { PrismaClient, type Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { ROLE_LABELS, type RoleKey } from "../src/server/rbac/roles";
import { DEFAULT_PRICING } from "../src/server/estimator/pricing";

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
      legalName: "All Heights Wales Ltd",
      email: "allheightswalesltd@gmail.com",
      city: "Swansea",
      brandColor: "#1d4ed8",
    },
  });

  // --- Pricing configuration (All Heights Wales defaults) ---
  await prisma.pricingConfig.upsert({
    where: { tenantId: tenant.id },
    update: {},
    create: {
      tenantId: tenant.id,
      currency: DEFAULT_PRICING.currency,
      minimumCharge: DEFAULT_PRICING.minimumCharge,
      includedWeeks: DEFAULT_PRICING.includedWeeks,
      additionalHirePercent: DEFAULT_PRICING.additionalHirePercent,
      additionalHirePeriodWeeks: DEFAULT_PRICING.additionalHirePeriodWeeks,
      vatRatePercent: DEFAULT_PRICING.vatRatePercent,
      metreBands: DEFAULT_PRICING.metreBands as unknown as Prisma.InputJsonValue,
      towerBands: DEFAULT_PRICING.towerBands as unknown as Prisma.InputJsonValue,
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

  // --- Phase 3: workforce + fleet resources ---
  // Link the supervisor and scaffolder logins to employee records so the
  // supervisor/worker portal and self clock-in work out of the box.
  const supervisorUser = await prisma.user.findUnique({
    where: { email: "supervisor@allheightswales.co.uk" },
  });
  const scaffolderUser = await prisma.user.findUnique({
    where: { email: "scaffolder@allheightswales.co.uk" },
  });

  const employees: { firstName: string; lastName: string; jobRole: string; userId?: string | null }[] = [
    { firstName: "Sam", lastName: "Supervisor", jobRole: "Supervisor", userId: supervisorUser?.id },
    { firstName: "Scott", lastName: "Scaffolder", jobRole: "Advanced Scaffolder", userId: scaffolderUser?.id },
    { firstName: "Liam", lastName: "Labourer", jobRole: "Labourer" },
    { firstName: "Alex", lastName: "Apprentice", jobRole: "Apprentice" },
  ];

  let empSeq = 1;
  for (const e of employees) {
    const reference = `EMP-${String(empSeq++).padStart(4, "0")}`;
    await prisma.employee.upsert({
      where: { tenantId_reference: { tenantId: tenant.id, reference } },
      update: {},
      create: {
        tenantId: tenant.id,
        reference,
        firstName: e.firstName,
        lastName: e.lastName,
        jobRole: e.jobRole,
        userId: e.userId ?? null,
      },
    });
  }
  // Keep the EMPLOYEE sequence in step so app-created refs don't collide.
  await prisma.numberSequence.upsert({
    where: { tenantId_entity: { tenantId: tenant.id, entity: "EMPLOYEE" } },
    update: { next: empSeq },
    create: { tenantId: tenant.id, entity: "EMPLOYEE", next: empSeq },
  });

  await prisma.vehicle.upsert({
    where: { tenantId_reference: { tenantId: tenant.id, reference: "VEH-0001" } },
    update: {},
    create: {
      tenantId: tenant.id,
      reference: "VEH-0001",
      registration: "AH21 WAL",
      make: "Ford",
      model: "Transit",
      type: "Flatbed",
    },
  });
  await prisma.numberSequence.upsert({
    where: { tenantId_entity: { tenantId: tenant.id, entity: "VEHICLE" } },
    update: { next: 2 },
    create: { tenantId: tenant.id, entity: "VEHICLE", next: 2 },
  });

  // --- Phase 4: a default RAMS template ---
  const existingTpl = await prisma.ramsTemplate.findFirst({
    where: { tenantId: tenant.id, name: "Standard access scaffold" },
  });
  if (!existingTpl) {
    const { DEFAULT_RAMS_CONTENT } = await import("../src/server/safety/rams");
    await prisma.ramsTemplate.create({
      data: {
        tenantId: tenant.id,
        name: "Standard access scaffold",
        category: "Access",
        content: DEFAULT_RAMS_CONTENT as unknown as Prisma.InputJsonValue,
      },
    });
  }

  // --- Phase 5: opening stock + a supplier ---
  const supplierExists = await prisma.supplier.findFirst({ where: { tenantId: tenant.id } });
  if (!supplierExists) {
    await prisma.supplier.create({
      data: { tenantId: tenant.id, reference: "SUP-0001", name: "SGB Scaffolding Supplies", contactName: "Trade Desk", email: "sales@sgb.example" },
    });
    await prisma.numberSequence.upsert({
      where: { tenantId_entity: { tenantId: tenant.id, entity: "SUPPLIER" } },
      update: { next: 2 }, create: { tenantId: tenant.id, entity: "SUPPLIER", next: 2 },
    });
  }

  const stockExists = await prisma.stockItem.findFirst({ where: { tenantId: tenant.id } });
  if (!stockExists) {
    const lines: { category: "STANDARD" | "LEDGER" | "TRANSOM" | "BOARD" | "FITTING" | "BASE_PLATE"; name: string; qty: number; min: number; cost: number; unit: string }[] = [
      { category: "STANDARD", name: "Standard 3.0m", qty: 800, min: 100, cost: 15, unit: "each" },
      { category: "LEDGER", name: "Ledger 2.4m", qty: 600, min: 80, cost: 12, unit: "each" },
      { category: "TRANSOM", name: "Transom 1.2m", qty: 500, min: 80, cost: 9, unit: "each" },
      { category: "BOARD", name: "Scaffold board 3.9m", qty: 1200, min: 150, cost: 18, unit: "each" },
      { category: "FITTING", name: "Double coupler", qty: 3000, min: 400, cost: 3, unit: "each" },
      { category: "BASE_PLATE", name: "Base plate", qty: 400, min: 50, cost: 6, unit: "each" },
    ];
    let seq = 1;
    const { randomBytes } = await import("node:crypto");
    for (const l of lines) {
      const reference = `STK-${String(seq++).padStart(4, "0")}`;
      const item = await prisma.stockItem.create({
        data: {
          tenantId: tenant.id, reference, qrToken: randomBytes(16).toString("base64url"),
          category: l.category, name: l.name, unit: l.unit,
          currentQuantity: l.qty, minimumQuantity: l.min, replacementCost: l.cost,
        },
      });
      await prisma.stockMovement.create({
        data: { tenantId: tenant.id, stockItemId: item.id, type: "RECEIPT", quantity: l.qty, reason: "Opening stock" },
      });
    }
    await prisma.numberSequence.upsert({
      where: { tenantId_entity: { tenantId: tenant.id, entity: "STOCK" } },
      update: { next: seq }, create: { tenantId: tenant.id, entity: "STOCK", next: seq },
    });
  }

  console.log("Seed complete.");
  console.log(`Tenant: ${tenant.name} (${tenant.slug})`);
  console.log(`Users: ${TENANT_USERS.length + 1} (password: ${DEV_PASSWORD})`);
  console.log(`Employees: ${employees.length}, Vehicles: 1`);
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
