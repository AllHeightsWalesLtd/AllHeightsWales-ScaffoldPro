/**
 * ScaffoldOS demo seed — All Heights Wales Ltd.
 *
 * Builds a realistic, fully-interconnected demonstration dataset covering
 * Phases 1–5. The flagship "golden thread" job is driven through the real
 * service layer so every timeline event, signature, inspection, defect and
 * stock movement is authentic; supporting breadth is created directly.
 *
 * Re-runnable: it deletes and rebuilds the All Heights Wales tenant.
 */

import { PrismaClient, type Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { ROLE_LABELS, type RoleKey } from "../src/server/rbac/roles";
import type { ActorContext } from "../src/server/rbac/authorize";
import { DEFAULT_RAMS_CONTENT } from "../src/server/safety/rams";
import { DEFAULT_PRICING } from "../src/server/estimator/pricing";

// Services (drive authentic, linked data).
import { createLead, convertLeadToCustomer, setLeadStage } from "../src/server/commercial/leads";
import { createContact, createSite } from "../src/server/commercial/customers";
import { createEstimate } from "../src/server/estimator/estimates";
import { createQuoteFromEstimate, sendQuote, acceptQuote, declineQuote } from "../src/server/quotes/quotes";
import { createEmployee, addQualification, recordAbsence } from "../src/server/workforce/employees";
import { createVehicle } from "../src/server/fleet/vehicles";
import { createPlant, schedulePlantInspection } from "../src/server/fleet/plant";
import { scheduleJob, allocateCrew, allocateVehicle, updateProgress, setJobStatus } from "../src/server/jobs/operations";
import { addJobStockMaterial } from "../src/server/inventory/reservations";
import { createLoadSheet, markLoaded, returnLoadSheet } from "../src/server/inventory/loadsheets";
import { createSupplier, createPurchaseOrder, receivePurchaseOrder } from "../src/server/inventory/procurement";
import { clockIn, clockOut, correctAttendance } from "../src/server/attendance/attendance";
import { generateRamsForJob, submitRamsForApproval, approveRams, acknowledgeRams } from "../src/server/safety/rams";
import { createBriefing, signBriefing } from "../src/server/safety/briefings";
import { completeHandover } from "../src/server/safety/handover";
import { completeInspection } from "../src/server/safety/inspections";
import { raiseDefect, addCorrectiveAction, updateDefectStatus } from "../src/server/safety/defects";

const prisma = new PrismaClient();
const DEMO_PASSWORD = "Password123!";
const daysAgo = (n: number) => new Date(Date.now() - n * 86400_000);
const daysAhead = (n: number) => new Date(Date.now() + n * 86400_000);

async function main() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);

  // Platform super admin (global).
  await prisma.user.upsert({
    where: { email: "admin@scaffoldos.app" },
    update: { passwordHash },
    create: { email: "admin@scaffoldos.app", fullName: "ScaffoldOS Super Admin", passwordHash, isPlatformAdmin: true },
  });

  // Fresh tenant: delete any existing All Heights Wales (cascade) and rebuild.
  const existing = await prisma.tenant.findUnique({ where: { slug: "all-heights-wales" } });
  if (existing) {
    // Remove memberships' users that are tenant-specific.
    const members = await prisma.membership.findMany({ where: { tenantId: existing.id }, select: { userId: true } });
    await prisma.tenant.delete({ where: { id: existing.id } });
    for (const m of members) {
      await prisma.user.delete({ where: { id: m.userId } }).catch(() => undefined);
    }
  }

  const tenant = await prisma.tenant.create({
    data: {
      name: "All Heights Wales Ltd",
      slug: "all-heights-wales",
      status: "ACTIVE",
      legalName: "All Heights Wales Ltd",
      email: "office@allheightswales.co.uk",
      phone: "01792 123456",
      addressLine1: "Unit 7, Cwmdu Industrial Estate",
      city: "Swansea",
      postcode: "SA5 8JF",
      vatNumber: "GB 123 4567 89",
      companyNumber: "09876543",
      brandColor: "#1d4ed8",
    },
  });
  const tenantId = tenant.id;

  await prisma.pricingConfig.create({
    data: {
      tenantId, currency: DEFAULT_PRICING.currency, minimumCharge: DEFAULT_PRICING.minimumCharge,
      includedWeeks: DEFAULT_PRICING.includedWeeks, additionalHirePercent: DEFAULT_PRICING.additionalHirePercent,
      additionalHirePeriodWeeks: DEFAULT_PRICING.additionalHirePeriodWeeks, vatRatePercent: DEFAULT_PRICING.vatRatePercent,
      metreBands: DEFAULT_PRICING.metreBands as unknown as Prisma.InputJsonValue,
      towerBands: DEFAULT_PRICING.towerBands as unknown as Prisma.InputJsonValue,
    },
  });

  await prisma.ramsTemplate.create({
    data: { tenantId, name: "Standard access scaffold", category: "Access", content: DEFAULT_RAMS_CONTENT as unknown as Prisma.InputJsonValue },
  });

  // --- Users (one per role) ---
  const roleUsers: { key: string; email: string; name: string; role: RoleKey }[] = [
    { key: "owner", email: "owner@allheightswales.co.uk", name: "Rhys Powell", role: "COMPANY_OWNER" },
    { key: "md", email: "md@allheightswales.co.uk", name: "Bethan Powell", role: "MANAGING_DIRECTOR" },
    { key: "contracts", email: "contracts@allheightswales.co.uk", name: "Gareth Evans", role: "CONTRACTS_MANAGER" },
    { key: "ops", email: "ops@allheightswales.co.uk", name: "Carys Morgan", role: "OPERATIONS_MANAGER" },
    { key: "commercial", email: "commercial@allheightswales.co.uk", name: "Lloyd Griffiths", role: "COMMERCIAL_MANAGER" },
    { key: "hs", email: "hs@allheightswales.co.uk", name: "Siân Roberts", role: "HEALTH_SAFETY_MANAGER" },
    { key: "office", email: "office@allheightswales.co.uk", name: "Nia Hughes", role: "OFFICE_ADMINISTRATOR" },
    { key: "accounts", email: "accounts@allheightswales.co.uk", name: "Alun Price", role: "PAYROLL_ACCOUNTS" },
    { key: "yard", email: "yard@allheightswales.co.uk", name: "Dai Thomas", role: "YARD_MANAGER" },
    { key: "fleet", email: "fleet@allheightswales.co.uk", name: "Huw Jenkins", role: "FLEET_MANAGER" },
    { key: "supervisor", email: "supervisor@allheightswales.co.uk", name: "Owen Davies", role: "SUPERVISOR" },
    { key: "scaffolder", email: "scaffolder@allheightswales.co.uk", name: "Scott Williams", role: "ADVANCED_SCAFFOLDER" },
    { key: "apprentice", email: "apprentice@allheightswales.co.uk", name: "Kyle Bevan", role: "APPRENTICE" },
    { key: "labourer", email: "labourer@allheightswales.co.uk", name: "Liam Rees", role: "LABOURER" },
    { key: "customer", email: "customer@churchill-homes.co.uk", name: "Mark Churchill", role: "CUSTOMER" },
  ];
  const userByKey: Record<string, string> = {};
  for (const u of roleUsers) {
    const user = await prisma.user.create({ data: { email: u.email, fullName: u.name, passwordHash } });
    userByKey[u.key] = user.id;
    const membership = await prisma.membership.create({ data: { tenantId, userId: user.id, status: "ACTIVE" } });
    await prisma.membershipRole.create({ data: { membershipId: membership.id, roleKey: u.role } });
  }

  const owner: ActorContext = { userId: userByKey.owner!, tenantId, roles: ["COMPANY_OWNER"], isPlatformAdmin: false };

  // --- Workforce (employees, some linked to logins) ---
  const empDefs: { first: string; last: string; role: string; userKey?: string; rate: number }[] = [
    { first: "Owen", last: "Davies", role: "Supervisor", userKey: "supervisor", rate: 24 },
    { first: "Scott", last: "Williams", role: "Advanced Scaffolder", userKey: "scaffolder", rate: 20 },
    { first: "Kyle", last: "Bevan", role: "Apprentice", userKey: "apprentice", rate: 12 },
    { first: "Liam", last: "Rees", role: "Labourer", userKey: "labourer", rate: 13 },
    { first: "Dai", last: "Thomas", role: "Yard Manager", userKey: "yard", rate: 22 },
    { first: "Jac", last: "Lewis", role: "Advanced Scaffolder", rate: 20 },
    { first: "Ffion", last: "Owen", role: "Scaffolder", rate: 18 },
  ];
  const emps: { id: string; name: string; role: string }[] = [];
  for (const e of empDefs) {
    const emp = await createEmployee(owner, { firstName: e.first, lastName: e.last, jobRole: e.role, hourlyRate: e.rate, userId: e.userKey ? userByKey[e.userKey] : undefined } as never);
    emps.push({ id: emp.id, name: `${e.first} ${e.last}`, role: e.role });
  }
  const supervisor = emps[0]!;
  const crew = [emps[1]!, emps[2]!, emps[3]!, emps[5]!];

  // Qualifications (one expiring soon) + holidays.
  await addQualification(owner, { employeeId: emps[1]!.id, type: "CISRS", name: "CISRS Advanced Scaffolder", reference: "CIS-88421", expiresAt: daysAhead(400) } as never);
  await addQualification(owner, { employeeId: emps[0]!.id, type: "CISRS", name: "CISRS Supervisor", reference: "CIS-55110", expiresAt: daysAhead(30) } as never); // expiring soon
  await addQualification(owner, { employeeId: emps[2]!.id, type: "CSCS", name: "CSCS Labourer Card", expiresAt: daysAhead(200) } as never);
  await addQualification(owner, { employeeId: emps[1]!.id, type: "TRAINING", name: "Working at Height Refresher", expiresAt: daysAhead(-10) } as never); // expired
  await recordAbsence(owner, { employeeId: emps[3]!.id, type: "HOLIDAY", startDate: daysAhead(5), endDate: daysAhead(12), note: "Annual leave" } as never);
  await recordAbsence(owner, { employeeId: emps[6]!.id, type: "SICK", startDate: daysAgo(2), endDate: daysAhead(1) } as never);

  // --- Fleet & plant ---
  const van = await createVehicle(owner, { registration: "AH21 WAL", make: "Ford", model: "Transit", type: "Flatbed" });
  const lorry = await createVehicle(owner, { registration: "CV19 SCF", make: "DAF", model: "LF", type: "Dropside Lorry" });
  const trailer = await createVehicle(owner, { registration: "TR20 AHW", make: "Ifor Williams", model: "GX126", type: "Plant Trailer" });
  await prisma.vehicle.update({ where: { id: van.id }, data: { mileage: 84210, fuelType: "Diesel", motExpiry: daysAhead(20), taxExpiry: daysAhead(120), insuranceExpiry: daysAhead(200), nextServiceAt: daysAhead(15), driverEmployeeId: emps[1]!.id } });
  await prisma.vehicle.update({ where: { id: lorry.id }, data: { mileage: 152300, fuelType: "Diesel", motExpiry: daysAhead(-3), taxExpiry: daysAhead(90), insuranceExpiry: daysAhead(200) } }); // MOT expired
  await prisma.vehicleDefect.create({ data: { tenantId, vehicleId: lorry.id, description: "Nearside indicator intermittent", severity: "minor", reportedByUserId: userByKey.fleet } });
  await prisma.vehicleCheck.create({ data: { tenantId, vehicleId: van.id, checkedByUserId: userByKey.scaffolder, mileage: 84210, passed: true, notes: "All good" } });
  await prisma.fuelLog.create({ data: { tenantId, vehicleId: van.id, litres: 62, cost: 96.5, mileage: 84210 } });

  const forklift = await createPlant(owner, { type: "TELEHANDLER", name: "JCB 540-140 Telehandler", serialNumber: "JCB540-2291", location: "Yard" });
  const genny = await createPlant(owner, { type: "GENERATOR", name: "Honda EU30 Generator", serialNumber: "HON-3320", location: "Yard" });
  await schedulePlantInspection(owner, forklift.id, { type: "LOLER", dueAt: daysAhead(10) });
  await schedulePlantInspection(owner, forklift.id, { type: "PUWER", dueAt: daysAhead(120) });
  await schedulePlantInspection(owner, genny.id, { type: "PAT", dueAt: daysAhead(-5) }); // overdue

  // --- Inventory (opening stock) ---
  const stockDefs: { cat: string; name: string; qty: number; min: number; cost: number }[] = [
    { cat: "STANDARD", name: "Standard 3.0m", qty: 900, min: 120, cost: 15 },
    { cat: "STANDARD", name: "Standard 2.0m", qty: 500, min: 80, cost: 11 },
    { cat: "LEDGER", name: "Ledger 2.4m", qty: 650, min: 90, cost: 12 },
    { cat: "TRANSOM", name: "Transom 1.2m", qty: 520, min: 90, cost: 9 },
    { cat: "BOARD", name: "Scaffold board 3.9m", qty: 1300, min: 160, cost: 18 },
    { cat: "FITTING", name: "Double coupler", qty: 3200, min: 400, cost: 3 },
    { cat: "FITTING", name: "Swivel coupler", qty: 90, min: 300, cost: 4 }, // low stock
    { cat: "BASE_PLATE", name: "Base plate", qty: 420, min: 60, cost: 6 },
    { cat: "LADDER", name: "Ladder 4.0m", qty: 40, min: 10, cost: 65 },
  ];
  const stock: Record<string, string> = {};
  const stockId = (name: string): string => {
    const v = stock[name];
    if (!v) throw new Error(`Unknown stock item: ${name}`);
    return v;
  };
  let stkSeq = 1;
  for (const s of stockDefs) {
    const item = await prisma.stockItem.create({
      data: { tenantId, reference: `STK-${String(stkSeq++).padStart(4, "0")}`, qrToken: randomBytes(16).toString("base64url"), category: s.cat as never, name: s.name, unit: "each", currentQuantity: s.qty, minimumQuantity: s.min, replacementCost: s.cost },
    });
    await prisma.stockMovement.create({ data: { tenantId, stockItemId: item.id, type: "RECEIPT", quantity: s.qty, reason: "Opening stock" } });
    stock[s.name] = item.id;
  }
  await prisma.numberSequence.upsert({ where: { tenantId_entity: { tenantId, entity: "STOCK" } }, update: { next: stkSeq }, create: { tenantId, entity: "STOCK", next: stkSeq } });
  // Some damaged/quarantined stock.
  await prisma.stockItem.update({ where: { id: stockId("Scaffold board 3.9m") }, data: { damagedQuantity: 24, repairQuantity: 8 } });
  await prisma.stockMovement.create({ data: { tenantId, stockItemId: stockId("Scaffold board 3.9m"), type: "DAMAGE", quantity: 24, reason: "Split boards returned from site" } });

  // --- Suppliers & procurement ---
  const sgb = await createSupplier(owner, { name: "SGB Scaffolding Supplies", contactName: "Trade Desk", email: "sales@sgb.example", phone: "029 2000 1000" });
  const generation = await createSupplier(owner, { name: "Generation Hire (South Wales)", contactName: "Depot", email: "swansea@generationhire.example" });
  const poReceived = await createPurchaseOrder(owner, { supplierId: sgb.id, lines: [{ stockItemId: stockId("Double coupler"), description: "Double coupler", quantity: 500, unitCost: 2.9 }] });
  await receivePurchaseOrder(owner, poReceived.id);
  await createPurchaseOrder(owner, { supplierId: sgb.id, expectedDate: daysAhead(7), lines: [{ stockItemId: stockId("Swivel coupler"), description: "Swivel coupler (restock)", quantity: 500, unitCost: 3.8 }] }); // outstanding

  // ---------------------------------------------------------------------------
  // Customers, sites, leads, quotes, jobs
  // ---------------------------------------------------------------------------

  // Helper: run commercial chain to an accepted job.
  async function makeAcceptedJob(opts: {
    leadTitle: string; customerName: string; contactName: string; contactEmail: string;
    siteName: string; sitePostcode: string; length: number; lifts: number; hireWeeks?: number;
    scope: string; costs?: { labour: number; materials: number; transport: number };
  }) {
    const lead = await createLead(owner, { title: opts.leadTitle, source: "PHONE", contactName: opts.contactName, contactEmail: opts.contactEmail, contactPhone: "01792 900900" } as never);
    const customer = await convertLeadToCustomer(owner, lead.id);
    await prisma.customer.update({ where: { id: customer.id }, data: { name: opts.customerName } });
    await createContact(owner, { customerId: customer.id, name: opts.contactName, email: opts.contactEmail, phone: "07700 900123", isPrimary: true } as never);
    const site = await createSite(owner, { customerId: customer.id, name: opts.siteName, addressLine1: opts.siteName, city: "Swansea", postcode: opts.sitePostcode } as never);
    const estimate = await createEstimate(owner, {
      customerId: customer.id, siteId: site.id, leadId: lead.id,
      input: { lengthMetres: opts.length, numberOfLifts: opts.lifts, hireWeeks: opts.hireWeeks ?? 12, costs: { labour: opts.costs?.labour ?? 400, materials: opts.costs?.materials ?? 200, transport: opts.costs?.transport ?? 80, supplier: 0, permits: 0, design: 0, other: 0 } } as never,
    });
    const quote = await createQuoteFromEstimate(owner, { estimateId: estimate.id, customerId: customer.id, siteId: site.id, leadId: lead.id, scope: opts.scope });
    await sendQuote(owner, quote.id);
    const q = await prisma.quote.findUniqueOrThrow({ where: { id: quote.id } });
    const { jobId } = await acceptQuote(q.publicToken, { signerName: opts.contactName, signatureData: sigData() }, { ipAddress: "203.0.113.10" });
    return { jobId, customerId: customer.id, siteId: site.id, leadId: lead.id };
  }

  function sigData() { return "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="; }

  async function ramsApprovedSigned(jobId: string, signers: { id: string; name: string }[]) {
    const rams = await generateRamsForJob(owner, jobId);
    await submitRamsForApproval(owner, rams.id);
    await approveRams(owner, rams.id, { signerName: supervisor.name, signatureData: sigData() });
    for (const s of signers) await acknowledgeRams(owner, rams.id, { employeeId: s.id, signerName: s.name, signatureData: sigData() });
    return rams;
  }

  // JOB A — flagship: ON HIRE, compliant, full safety + logistics.
  const a = await makeAcceptedJob({ leadTitle: "New build scaffold — Marina apartments", customerName: "Coastal Developments Ltd", contactName: "Helen Prosser", contactEmail: "helen@coastaldev.example", siteName: "12 Marina Walk", sitePostcode: "SA1 1FZ", length: 40, lifts: 5, hireWeeks: 16, scope: "Supply, erect, hire and dismantle independent access scaffold to all four elevations of the new marina apartment block, including loading bay and pavement gantry." });
  await addJobStockMaterial(owner, a.jobId, { stockItemId: stockId("Standard 3.0m"), quantity: 120 });
  await addJobStockMaterial(owner, a.jobId, { stockItemId: stockId("Ledger 2.4m"), quantity: 90 });
  await addJobStockMaterial(owner, a.jobId, { stockItemId: stockId("Scaffold board 3.9m"), quantity: 160 });
  await scheduleJob(owner, a.jobId, { scheduledStart: daysAgo(9), scheduledEnd: daysAgo(6), supervisorEmployeeId: supervisor.id, priority: "HIGH" } as never);
  await allocateCrew(owner, a.jobId, crew.map((c) => c.id));
  await allocateVehicle(owner, a.jobId, lorry.id);
  await ramsApprovedSigned(a.jobId, crew);
  const talkA = await createBriefing(owner, a.jobId, { title: "Working at height & loading bay", content: "Harness on unguarded lifts. Loading bay gate closed when not in use. Exclusion zone to pavement gantry." });
  for (const c of crew) await signBriefing(owner, talkA.id, { employeeId: c.id, signerName: c.name, signatureData: sigData() });
  const inductionA = await createBriefing(owner, a.jobId, { type: "SITE_INDUCTION", title: "Site induction — Marina Walk", content: "Site access via Marina Walk. First aider: Owen Davies. Welfare on level 0. Emergency assembly at main gate." });
  await signBriefing(owner, inductionA.id, { employeeId: crew[0]!.id, signerName: crew[0]!.name, signatureData: sigData() });
  // Load sheet: create, load, partially return with damage.
  const lsA = await createLoadSheet(owner, a.jobId, { vehicleId: lorry.id, driverEmployeeId: crew[0]!.id });
  await markLoaded(owner, lsA.id);
  // Attendance for the crew.
  for (const c of crew.slice(0, 3)) {
    const att = await clockIn(owner, { employeeId: c.id, jobId: a.jobId, lat: 51.62, lng: -3.94 });
    await clockOut(owner, att.id);
    await correctAttendance(owner, att.id, { clockInAt: daysAgo(8), clockOutAt: new Date(daysAgo(8).getTime() + 8.5 * 3600_000), note: "Standard shift" } as never);
  }
  // Handover → digital twin + QR + initial inspection.
  const hoA = await completeHandover(owner, a.jobId, { customerName: "Helen Prosser", signature: { signerName: "Helen Prosser", signatureData: sigData() }, scaffold: { scaffoldType: "Independent access + loading bay", lengthMetres: 40, lifts: 5, address: "12 Marina Walk, Swansea SA1 1FZ" } }, { ipAddress: "203.0.113.10" });
  await prisma.scaffold.update({ where: { id: hoA.scaffold.id }, data: { erectedAt: daysAgo(6), hireStart: daysAgo(6) } });
  // Complete initial inspection → schedules 7-day; raise + close a defect.
  const inspA = await completeInspection(owner, hoA.inspection.id, { checklist: [{ label: "Guardrails to all lifts", checked: true }, { label: "Ties adequate", checked: true }, { label: "Scafftag present", checked: true }], result: "PASS", notes: "Structure sound at handover.", signature: { signerName: supervisor.name, signatureData: sigData() } } as never);
  const defA = await raiseDefect(owner, { scaffoldId: hoA.scaffold.id, description: "Missing toe board to loading bay, lift 3", severity: "MAJOR" } as never);
  await addCorrectiveAction(owner, defA.id, { description: "Fit toe board and re-inspect loading bay", assignedToEmployeeId: crew[0]!.id, dueDate: daysAgo(4) });
  await updateDefectStatus(owner, defA.id, "CLOSED", "Toe board fitted and checked by supervisor.");
  await setJobStatus(owner, a.jobId, "ON_HIRE");
  void inspA;

  // JOB B — IN PROGRESS (erection underway).
  const b = await makeAcceptedJob({ leadTitle: "Chimney repair access — Uplands", customerName: "Churchill Homes Ltd", contactName: "Mark Churchill", contactEmail: "customer@churchill-homes.co.uk", siteName: "45 Eaton Crescent", sitePostcode: "SA1 4QN", length: 18, lifts: 4, scope: "Erect and hire chimney access scaffold with roof edge protection to rear elevation." });
  await addJobStockMaterial(owner, b.jobId, { stockItemId: stockId("Standard 3.0m"), quantity: 60 });
  await addJobStockMaterial(owner, b.jobId, { stockItemId: stockId("Scaffold board 3.9m"), quantity: 70 });
  await scheduleJob(owner, b.jobId, { scheduledStart: daysAgo(1), scheduledEnd: daysAhead(1), supervisorEmployeeId: supervisor.id, priority: "NORMAL" } as never);
  await allocateCrew(owner, b.jobId, [crew[0]!.id, crew[1]!.id]);
  await allocateVehicle(owner, b.jobId, van.id);
  await ramsApprovedSigned(b.jobId, [crew[0]!, crew[1]!]);
  const talkB = await createBriefing(owner, b.jobId, { title: "Fragile roof awareness", content: "Do not access roof. Edge protection to be fitted before any roof work by others." });
  await signBriefing(owner, talkB.id, { employeeId: crew[0]!.id, signerName: crew[0]!.name, signatureData: sigData() });
  const lsB = await createLoadSheet(owner, b.jobId, { vehicleId: van.id, driverEmployeeId: crew[0]!.id });
  await markLoaded(owner, lsB.id);
  const attB = await clockIn(owner, { employeeId: crew[0]!.id, jobId: b.jobId, lat: 51.61, lng: -3.96 });
  void attB; // left clocked in — "on site now"
  await updateProgress(owner, b.jobId, 60, "Base and first three lifts up.");

  // JOB C — SCHEDULED (upcoming next week).
  const c = await makeAcceptedJob({ leadTitle: "Shop front refurbishment — Wind Street", customerName: "Prospect Retail Ltd", contactName: "Rachel Bright", contactEmail: "rachel@prospectretail.example", siteName: "88 Wind Street", sitePostcode: "SA1 1DZ", length: 12, lifts: 3, scope: "Erect pavement gantry and access scaffold to shop front for refurbishment." });
  await addJobStockMaterial(owner, c.jobId, { stockItemId: stockId("Standard 2.0m"), quantity: 40 });
  await scheduleJob(owner, c.jobId, { scheduledStart: daysAhead(4), scheduledEnd: daysAhead(6), supervisorEmployeeId: supervisor.id, priority: "NORMAL" } as never);
  await allocateCrew(owner, c.jobId, [crew[1]!.id, crew[2]!.id]);
  await allocateVehicle(owner, c.jobId, van.id);
  await generateRamsForJob(owner, c.jobId); // RAMS in draft, awaiting approval

  // JOB D — DISMANTLE REQUESTED (scaffold coming down).
  const d = await makeAcceptedJob({ leadTitle: "Re-roof access — Mumbles", customerName: "Gower Roofing Co", contactName: "Steffan Hopkin", contactEmail: "steff@gowerroofing.example", siteName: "3 Newton Road", sitePostcode: "SA3 4BF", length: 22, lifts: 4, hireWeeks: 12, scope: "Access scaffold for full re-roof. Dismantle on completion." });
  await scheduleJob(owner, d.jobId, { scheduledStart: daysAgo(40), scheduledEnd: daysAgo(38), supervisorEmployeeId: supervisor.id } as never);
  await allocateCrew(owner, d.jobId, [crew[0]!.id, crew[3]!.id]);
  const ramsD = await generateRamsForJob(owner, d.jobId);
  await submitRamsForApproval(owner, ramsD.id);
  await approveRams(owner, ramsD.id, { signerName: supervisor.name, signatureData: sigData() });
  const hoD = await completeHandover(owner, d.jobId, { customerName: "Steffan Hopkin", signature: { signerName: "Steffan Hopkin", signatureData: sigData() }, scaffold: { scaffoldType: "Independent access", lengthMetres: 22, lifts: 4, address: "3 Newton Road, Mumbles SA3 4BF" } });
  await prisma.scaffold.update({ where: { id: hoD.scaffold.id }, data: { erectedAt: daysAgo(38), hireStart: daysAgo(38) } });
  await completeInspection(owner, hoD.inspection.id, { checklist: [{ label: "Handover checks", checked: true }], result: "PASS", signature: { signerName: supervisor.name, signatureData: sigData() } } as never);
  await setJobStatus(owner, d.jobId, "DISMANTLE_REQUESTED", "Customer has finished roofing; dismantle requested.");

  // JOB E — COMPLETED & dismantled (historic).
  const e = await makeAcceptedJob({ leadTitle: "Gable end repair — Sketty", customerName: "Coastal Developments Ltd", contactName: "Helen Prosser", contactEmail: "helen@coastaldev.example", siteName: "1 De La Beche Road", sitePostcode: "SA2 9AR", length: 10, lifts: 3, scope: "Small access scaffold to gable end. Completed and dismantled." });
  await scheduleJob(owner, e.jobId, { scheduledStart: daysAgo(70), scheduledEnd: daysAgo(68), supervisorEmployeeId: supervisor.id } as never);
  await allocateCrew(owner, e.jobId, [crew[1]!.id]);
  const ramsE = await generateRamsForJob(owner, e.jobId);
  await submitRamsForApproval(owner, ramsE.id);
  await approveRams(owner, ramsE.id, { signerName: supervisor.name, signatureData: sigData() });
  const hoE = await completeHandover(owner, e.jobId, { customerName: "Helen Prosser", signature: { signerName: "Helen Prosser", signatureData: sigData() }, scaffold: { scaffoldType: "Access", lengthMetres: 10, lifts: 3 } });
  await prisma.scaffold.update({ where: { id: hoE.scaffold.id }, data: { erectedAt: daysAgo(68), hireStart: daysAgo(68), hireEnd: daysAgo(10), status: "DISMANTLED", dismantledAt: daysAgo(10) } });
  await completeInspection(owner, hoE.inspection.id, { checklist: [{ label: "Handover", checked: true }], result: "PASS", signature: { signerName: supervisor.name, signatureData: sigData() } } as never);
  await setJobStatus(owner, e.jobId, "DISMANTLED");
  await setJobStatus(owner, e.jobId, "COMPLETED");

  // ---------------------------------------------------------------------------
  // Commercial breadth: leads across stages, extra quotes (draft/sent/declined)
  // ---------------------------------------------------------------------------
  const newLead = await createLead(owner, { title: "Loft conversion access — Killay", source: "WEBSITE", contactName: "Tomos Wynne", contactEmail: "tomos@example.com", estimatedValue: 1800 } as never);
  void newLead; // stays NEW
  const contacted = await createLead(owner, { title: "Render repair scaffold — Gorseinon", source: "REFERRAL", contactName: "Delyth James", estimatedValue: 2600 } as never);
  await setLeadStage(owner, contacted.id, "CONTACTED");
  const estimating = await createLead(owner, { title: "Warehouse cladding — Llansamlet", source: "REPEAT_CUSTOMER", contactName: "Owens Logistics", estimatedValue: 14500 } as never);
  await setLeadStage(owner, estimating.id, "ESTIMATING");
  const lost = await createLead(owner, { title: "Garden wall — Bishopston", source: "PHONE", contactName: "Mr Hart", estimatedValue: 650 } as never);
  await setLeadStage(owner, lost.id, "LOST", "Went with a cheaper local firm.");

  // A quote SENT and awaiting acceptance (for the digital-acceptance demo).
  const sentCust = await createLead(owner, { title: "Office refurb access — SA1 Waterfront", source: "EMAIL", contactName: "Delyn Facilities", contactEmail: "fm@delyn.example" } as never);
  const sentCustomer = await convertLeadToCustomer(owner, sentCust.id);
  await prisma.customer.update({ where: { id: sentCustomer.id }, data: { name: "Delyn Facilities Management" } });
  const sentSite = await createSite(owner, { customerId: sentCustomer.id, name: "SA1 Waterfront, Kings Road", city: "Swansea", postcode: "SA1 8AS" } as never);
  const sentEst = await createEstimate(owner, { customerId: sentCustomer.id, siteId: sentSite.id, input: { lengthMetres: 30, numberOfLifts: 4, hireWeeks: 20 } as never });
  const sentQuote = await createQuoteFromEstimate(owner, { estimateId: sentEst.id, customerId: sentCustomer.id, siteId: sentSite.id, scope: "Erect and hire access scaffold to two elevations for office refurbishment." });
  await sendQuote(owner, sentQuote.id);
  const sentQuoteRow = await prisma.quote.findUniqueOrThrow({ where: { id: sentQuote.id } });

  // A DRAFT quote (not sent) and a DECLINED quote.
  const draftEst = await createEstimate(owner, { customerId: sentCustomer.id, input: { lengthMetres: 8, numberOfLifts: 2 } as never });
  await createQuoteFromEstimate(owner, { estimateId: draftEst.id, customerId: sentCustomer.id, scope: "Small tower for signage install (draft)." });
  const declEst = await createEstimate(owner, { customerId: sentCustomer.id, input: { lengthMetres: 15, numberOfLifts: 3 } as never });
  const declQuote = await createQuoteFromEstimate(owner, { estimateId: declEst.id, customerId: sentCustomer.id, scope: "Access scaffold (customer declined)." });
  await sendQuote(owner, declQuote.id);
  const declRow = await prisma.quote.findUniqueOrThrow({ where: { id: declQuote.id } });
  await declineQuote(declRow.publicToken, "Project postponed to next year.");

  // Fix reference sequences already advanced by services (no-op safety).

  console.log("── ScaffoldOS demo seed complete ──");
  console.log(`Tenant: ${tenant.name}`);
  console.log(`Users: ${roleUsers.length} role logins (+ super admin). Password: ${DEMO_PASSWORD}`);
  console.log(`Employees: ${emps.length}. Jobs: 5 (on-hire, in-progress, scheduled, dismantle-requested, completed).`);
  console.log(`Sent quote acceptance link token: ${sentQuoteRow.publicToken}`);
  console.log("Roles seeded:", roleUsers.map((u) => ROLE_LABELS[u.role]).join(", "));
}

main()
  .then(async () => { await prisma.$disconnect(); })
  .catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
