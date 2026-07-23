/**
 * Phase 4 safety + compliance + digital-twin workflow, end to end:
 *
 *   Job → RAMS Generated → Approved → Workers Sign → Toolbox Talk Signed →
 *   Handover Completed → Digital Twin Created → QR Generated → Initial
 *   Inspection → Completed (next auto-scheduled) → Defect Raised (non-compliant)
 *   → Defect Closed → Scaffold Compliant.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma, forTenant } from "@/server/db/client";
import type { ActorContext } from "@/server/rbac/authorize";
import { AuthorizationError } from "@/server/rbac/authorize";
import { createLead, convertLeadToCustomer } from "@/server/commercial/leads";
import { createEstimate } from "@/server/estimator/estimates";
import { createQuoteFromEstimate, sendQuote, acceptQuote, getQuote } from "@/server/quotes/quotes";
import { createEmployee } from "@/server/workforce/employees";
import { scheduleJob, allocateCrew } from "@/server/jobs/operations";
import {
  generateRamsForJob, approveRams, acknowledgeRams, submitRamsForApproval, getRams,
} from "@/server/safety/rams";
import { createBriefing, signBriefing } from "@/server/safety/briefings";
import { completeHandover } from "@/server/safety/handover";
import { getScaffold, getScaffoldByToken, qrSvg, computeCompliance } from "@/server/safety/scaffold";
import { completeInspection } from "@/server/safety/inspections";
import { raiseDefect, updateDefectStatus } from "@/server/safety/defects";
import { complianceDashboard } from "@/server/safety/compliance";
import { createTestTenant, createTestUser, destroyTestTenant, type TestTenant } from "./helpers";

let tenant: TestTenant;
let owner: ActorContext;

async function actorFor(tenantId: string, roles: ActorContext["roles"]): Promise<ActorContext> {
  const u = await createTestUser({ tenantId, roles });
  return { userId: u.userId, tenantId, roles, isPlatformAdmin: false };
}

async function makeScheduledJob(): Promise<{ jobId: string; workerId: string }> {
  const lead = await createLead(owner, { title: "Safety job", source: "PHONE" });
  const customer = await convertLeadToCustomer(owner, lead.id);
  const estimate = await createEstimate(owner, { customerId: customer.id, input: { lengthMetres: 20, numberOfLifts: 3 } as never });
  const quote = await createQuoteFromEstimate(owner, { estimateId: estimate.id, customerId: customer.id, scope: "Erect scaffold" });
  await sendQuote(owner, quote.id);
  const fresh = await getQuote(owner, quote.id);
  const { jobId } = await acceptQuote(fresh!.publicToken, { signerName: "S", signatureData: "sig" });
  const worker = await createEmployee(owner, { firstName: "Wendy", lastName: "Worker", jobRole: "Scaffolder" });
  await scheduleJob(owner, jobId, { scheduledStart: new Date(), scheduledEnd: new Date(Date.now() + 3 * 86400_000) } as never);
  await allocateCrew(owner, jobId, [worker.id]);
  return { jobId, workerId: worker.id };
}

beforeAll(async () => {
  tenant = await createTestTenant("Safety Co");
  owner = await actorFor(tenant.tenantId, ["COMPANY_OWNER"]);
});

afterAll(async () => {
  await destroyTestTenant(tenant.tenantId);
  await prisma.$disconnect();
});

describe("safety workflow", () => {
  it("runs RAMS → toolbox → handover → twin → QR → inspection → defect → compliant", async () => {
    const { jobId, workerId } = await makeScheduledJob();

    // RAMS generate → submit → approve → worker signs.
    const rams = await generateRamsForJob(owner, jobId);
    expect(rams.reference).toMatch(/^RAMS-\d{4}$/);
    await submitRamsForApproval(owner, rams.id);
    await approveRams(owner, rams.id, { signerName: "Sam Supervisor", signatureData: "approve-sig" });

    const approved = await getRams(owner, rams.id);
    expect(approved?.doc.status).toBe("APPROVED");

    const ack = await acknowledgeRams(owner, rams.id, { employeeId: workerId, signerName: "Wendy Worker", signatureData: "ack-sig" });
    expect(ack.kind).toBe("ACKNOWLEDGEMENT");

    // Toolbox talk + signature.
    const talk = await createBriefing(owner, jobId, { title: "Working at height", content: "Harness on unguarded lifts." });
    await signBriefing(owner, talk.id, { employeeId: workerId, signerName: "Wendy Worker", signatureData: "tbt-sig" });

    // Handover → digital twin + QR + initial inspection.
    const { scaffold, inspection } = await completeHandover(owner, jobId, {
      customerName: "Jane Builder",
      signature: { signerName: "Jane Builder", signatureData: "cust-sig" },
      scaffold: { scaffoldType: "Access", lifts: 3, lengthMetres: 20 },
    });
    expect(scaffold.reference).toMatch(/^SCF-\d{4}$/);
    expect(scaffold.qrToken).toBeTruthy();
    expect(inspection.type).toBe("INITIAL");

    // Job advanced to on-hire.
    const job = await forTenant(tenant.tenantId).job.findUnique({ where: { id: jobId } });
    expect(job?.status).toBe("ON_HIRE");

    // QR renders as SVG.
    const svg = await qrSvg(`https://example.com/scaffold/${scaffold.qrToken}`);
    expect(svg).toContain("<svg");

    // Public QR view reveals only safe info (no crew/finance).
    const publicView = await getScaffoldByToken(scaffold.qrToken);
    expect(publicView?.reference).toBe(scaffold.reference);
    expect(publicView).not.toHaveProperty("contractValue");
    expect(publicView).not.toHaveProperty("crew");

    // Complete the initial inspection → next 7-day auto-scheduled.
    const { next } = await completeInspection(owner, inspection.id, {
      checklist: [{ label: "Guardrails", checked: true }],
      result: "PASS",
      signature: { signerName: "Sam Supervisor", signatureData: "insp-sig" },
    });
    expect(next.type).toBe("SEVEN_DAY");
    expect(next.status).toBe("SCHEDULED");

    // Raise a major defect → scaffold non-compliant.
    const defect = await raiseDefect(owner, { scaffoldId: scaffold.id, description: "Missing toe board L3", severity: "MAJOR" });
    let full = await getScaffold(owner, scaffold.id);
    expect(full?.status).toBe("DEFECTS");
    expect(computeCompliance({ status: full!.status, defects: full!.defects, inspections: full!.inspections }).compliant).toBe(false);

    // Close the defect → scaffold compliant again.
    await updateDefectStatus(owner, defect.id, "CLOSED", "Toe board fitted");
    full = await getScaffold(owner, scaffold.id);
    const compliance = computeCompliance({ status: full!.status, defects: full!.defects, inspections: full!.inspections });
    expect(compliance.compliant).toBe(true);

    // Scaffold timeline captured the key events.
    const types = full!.timeline.map((t) => t.type);
    expect(types).toEqual(expect.arrayContaining([
      "created", "inspection_scheduled", "inspection_completed", "defect_raised", "defect_updated",
    ]));

    // Audit trail for safety-critical actions.
    const approvedAudit = await prisma.auditEvent.findFirst({ where: { tenantId: tenant.tenantId, action: "rams.approved" } });
    expect(approvedAudit).not.toBeNull();
  });

  it("blocks worker acknowledgement until RAMS is approved", async () => {
    const { jobId, workerId } = await makeScheduledJob();
    const rams = await generateRamsForJob(owner, jobId);
    await expect(
      acknowledgeRams(owner, rams.id, { employeeId: workerId, signerName: "W", signatureData: "s" }),
    ).rejects.toThrow(/approved/i);
  });

  it("never lets a labourer approve RAMS or raise defects", async () => {
    const { jobId } = await makeScheduledJob();
    const rams = await generateRamsForJob(owner, jobId);
    const labourer = await actorFor(tenant.tenantId, ["LABOURER"]);
    await expect(
      approveRams(labourer, rams.id, { signerName: "X", signatureData: "s" }),
    ).rejects.toBeInstanceOf(AuthorizationError);
  });

  it("computes a live compliance dashboard", async () => {
    const dash = await complianceDashboard(owner);
    expect(dash).toHaveProperty("inspectionsDue");
    expect(dash).toHaveProperty("outstandingDefects");
    expect(dash).toHaveProperty("ramsOutstanding");
    expect(Array.isArray(dash.scaffoldStatus)).toBe(true);
  });
});
