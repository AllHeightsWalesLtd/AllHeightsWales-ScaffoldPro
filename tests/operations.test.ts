/**
 * Phase 3 operations workflow, end to end at the service layer:
 *
 *   Quote Accepted → Job Created → Scheduled → Crew Allocated →
 *   Vehicle Allocated → Worker Clocks In → Supervisor Updates Progress →
 *   Job Completed
 *
 * Plus scheduling conflict detection and permission boundaries.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma, forTenant } from "@/server/db/client";
import type { ActorContext } from "@/server/rbac/authorize";
import { AuthorizationError } from "@/server/rbac/authorize";
import { createLead, convertLeadToCustomer } from "@/server/commercial/leads";
import { createEstimate } from "@/server/estimator/estimates";
import { createQuoteFromEstimate, sendQuote, acceptQuote, getQuote } from "@/server/quotes/quotes";
import { createEmployee, recordAbsence } from "@/server/workforce/employees";
import { createVehicle } from "@/server/fleet/vehicles";
import {
  scheduleJob,
  allocateCrew,
  allocateVehicle,
  updateProgress,
  completeJob,
  getJobFull,
} from "@/server/jobs/operations";
import { clockIn, clockOut } from "@/server/attendance/attendance";
import { planningData } from "@/server/planning/planning";
import {
  createTestTenant,
  createTestUser,
  destroyTestTenant,
  type TestTenant,
} from "./helpers";

let tenant: TestTenant;
let owner: ActorContext;

async function actorFor(tenantId: string, roles: ActorContext["roles"]): Promise<ActorContext> {
  const u = await createTestUser({ tenantId, roles });
  return { userId: u.userId, tenantId, roles, isPlatformAdmin: false };
}

/** Drive the commercial chain to produce a job, returning its id. */
async function makeJob(): Promise<string> {
  const lead = await createLead(owner, { title: "Ops job", source: "PHONE" });
  const customer = await convertLeadToCustomer(owner, lead.id);
  const estimate = await createEstimate(owner, {
    customerId: customer.id,
    input: { lengthMetres: 20, numberOfLifts: 3 } as never,
  });
  const quote = await createQuoteFromEstimate(owner, {
    estimateId: estimate.id,
    customerId: customer.id,
    scope: "Erect access scaffold",
  });
  await sendQuote(owner, quote.id);
  const fresh = await getQuote(owner, quote.id);
  const { jobId } = await acceptQuote(fresh!.publicToken, {
    signerName: "Signer",
    signatureData: "sig",
  });
  return jobId;
}

const nextWeek = () => new Date(Date.now() + 7 * 86400_000);
const nextWeekPlus = (days: number) => new Date(Date.now() + (7 + days) * 86400_000);

beforeAll(async () => {
  tenant = await createTestTenant("Ops Co");
  owner = await actorFor(tenant.tenantId, ["COMPANY_OWNER"]);
});

afterAll(async () => {
  await destroyTestTenant(tenant.tenantId);
  await prisma.$disconnect();
});

describe("operations workflow", () => {
  it("runs job → scheduled → crew → vehicle → clock in → progress → completed", async () => {
    const jobId = await makeJob();

    // Job created in the awaiting-scheduling state with an initial timeline event.
    const created = await getJobFull(owner, jobId);
    expect(created?.status).toBe("AWAITING_SCHEDULING");
    expect(created?.timeline.some((t) => t.type === "created")).toBe(true);

    const supervisor = await createEmployee(owner, { firstName: "Sam", lastName: "Super", jobRole: "Supervisor" });
    const worker = await createEmployee(owner, { firstName: "Will", lastName: "Worker", jobRole: "Scaffolder" });
    const vehicle = await createVehicle(owner, { registration: "AB12 CDE" });

    // Schedule
    const scheduled = await scheduleJob(owner, jobId, {
      scheduledStart: nextWeek(),
      scheduledEnd: nextWeekPlus(3),
      supervisorEmployeeId: supervisor.id,
    } as never);
    expect(scheduled.status).toBe("SCHEDULED");

    // Crew + vehicle
    const crew = await allocateCrew(owner, jobId, [worker.id]);
    expect(crew.conflicts).toHaveLength(0);
    const veh = await allocateVehicle(owner, jobId, vehicle.id);
    expect(veh.conflicts).toHaveLength(0);

    // Worker clocks in (manager-recorded), then progress moves job in progress.
    const attendance = await clockIn(owner, { employeeId: worker.id, jobId });
    expect(attendance.status).toBe("CLOCKED_IN");

    const inProgress = await updateProgress(owner, jobId, 50, "Standards up");
    expect(inProgress.status).toBe("IN_PROGRESS");
    expect(inProgress.progressPercent).toBe(50);

    await clockOut(owner, attendance.id);
    const done = await completeJob(owner, jobId);
    expect(done.status).toBe("COMPLETED");

    // Everything is wired together on the live job view.
    const full = await getJobFull(owner, jobId);
    expect(full?.progressPercent).toBe(100);
    expect(full?.assignments).toHaveLength(1);
    expect(full?.vehicleAssignments).toHaveLength(1);
    expect(full?.attendance).toHaveLength(1);
    expect(full?.supervisor?.id).toBe(supervisor.id);
    // Timeline captured each major step.
    const types = full!.timeline.map((t) => t.type);
    expect(types).toEqual(expect.arrayContaining([
      "created", "scheduled", "crew_allocated", "vehicle_allocated",
      "clock_in", "progress_updated", "status_changed",
    ]));
  });
});

describe("scheduling conflicts", () => {
  it("warns when a worker is double-booked across overlapping jobs", async () => {
    const jobA = await makeJob();
    const jobB = await makeJob();
    const worker = await createEmployee(owner, { firstName: "Dee", lastName: "Booked", jobRole: "Scaffolder" });

    await scheduleJob(owner, jobA, { scheduledStart: nextWeek(), scheduledEnd: nextWeekPlus(5) } as never);
    await scheduleJob(owner, jobB, { scheduledStart: nextWeek(), scheduledEnd: nextWeekPlus(5) } as never);

    const first = await allocateCrew(owner, jobA, [worker.id]);
    expect(first.conflicts).toHaveLength(0);
    const second = await allocateCrew(owner, jobB, [worker.id]);
    expect(second.conflicts.some((c) => c.kind === "worker_double_booked")).toBe(true);
  });

  it("warns when a worker has an overlapping holiday", async () => {
    const jobId = await makeJob();
    const worker = await createEmployee(owner, { firstName: "Holly", lastName: "Day", jobRole: "Labourer" });
    await recordAbsence(owner, {
      employeeId: worker.id,
      startDate: nextWeek(),
      endDate: nextWeekPlus(10),
    } as never);
    await scheduleJob(owner, jobId, { scheduledStart: nextWeek(), scheduledEnd: nextWeekPlus(2) } as never);
    const result = await allocateCrew(owner, jobId, [worker.id]);
    expect(result.conflicts.some((c) => c.kind === "worker_holiday")).toBe(true);
  });

  it("flags missing supervisor and materials on the planning board", async () => {
    const jobId = await makeJob();
    await scheduleJob(owner, jobId, { scheduledStart: nextWeek(), scheduledEnd: nextWeekPlus(1) } as never);
    const board = await planningData(owner, "month", nextWeek());
    const job = board.jobs.find((j) => j.id === jobId);
    expect(job).toBeDefined();
    expect(job!.warnings.some((w) => w.kind === "missing_supervisor")).toBe(true);
    expect(job!.warnings.some((w) => w.kind === "missing_materials")).toBe(true);
  });
});

describe("permissions", () => {
  it("a labourer cannot schedule or manage jobs", async () => {
    const jobId = await makeJob();
    const labourer = await actorFor(tenant.tenantId, ["LABOURER"]);
    await expect(
      scheduleJob(labourer, jobId, { scheduledStart: nextWeek(), scheduledEnd: nextWeek() } as never),
    ).rejects.toBeInstanceOf(AuthorizationError);
  });

  it("a worker cannot clock in another employee", async () => {
    const jobId = await makeJob();
    const other = await createEmployee(owner, { firstName: "Not", lastName: "Me", jobRole: "Scaffolder" });
    const labourer = await actorFor(tenant.tenantId, ["LABOURER"]);
    await expect(
      clockIn(labourer, { employeeId: other.id, jobId }),
    ).rejects.toBeInstanceOf(AuthorizationError);
  });
});
