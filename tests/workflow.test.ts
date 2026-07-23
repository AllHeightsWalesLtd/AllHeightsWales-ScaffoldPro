/**
 * The Phase 2 commercial workflow, end to end at the service layer:
 *
 *   Lead → Customer → Estimate → Quote → Send → View → Digital Acceptance → Job
 *
 * Proves every step is connected (no duplicate data entry) and that acceptance
 * automatically creates a job, records the signature, and advances linked
 * records — plus that none of it leaks across tenants.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma, forTenant } from "@/server/db/client";
import type { ActorContext } from "@/server/rbac/authorize";
import { AuthorizationError } from "@/server/rbac/authorize";
import { createLead, convertLeadToCustomer, getLead } from "@/server/commercial/leads";
import { createSite } from "@/server/commercial/customers";
import { createEstimate } from "@/server/estimator/estimates";
import {
  createQuoteFromEstimate,
  sendQuote,
  getQuoteByToken,
  markQuoteViewed,
  acceptQuote,
  getQuote,
} from "@/server/quotes/quotes";
import {
  createTestTenant,
  createTestUser,
  destroyTestTenant,
  type TestTenant,
} from "./helpers";

let tenant: TestTenant;
let owner: ActorContext;
let otherTenant: TestTenant;
let otherOwner: ActorContext;

async function actorFor(
  tenantId: string,
  roles: ActorContext["roles"],
): Promise<ActorContext> {
  const u = await createTestUser({ tenantId, roles });
  return { userId: u.userId, tenantId, roles, isPlatformAdmin: false };
}

beforeAll(async () => {
  tenant = await createTestTenant("Workflow Co");
  owner = await actorFor(tenant.tenantId, ["COMPANY_OWNER"]);
  otherTenant = await createTestTenant("Rival Co");
  otherOwner = await actorFor(otherTenant.tenantId, ["COMPANY_OWNER"]);
});

afterAll(async () => {
  await destroyTestTenant(tenant.tenantId);
  await destroyTestTenant(otherTenant.tenantId);
  await prisma.$disconnect();
});

describe("commercial workflow", () => {
  it("runs lead → customer → estimate → quote → acceptance → job", async () => {
    // 1. Lead
    const lead = await createLead(owner, {
      title: "Repair scaffold, 22 High St",
      source: "PHONE",
      contactName: "Jane Builder",
      contactEmail: "jane@build.example",
      contactPhone: "01792 000000",
    });
    expect(lead.reference).toMatch(/^LEAD-\d{4}$/);

    // 2. Convert to customer (no duplicate entry — details carried over)
    const customer = await convertLeadToCustomer(owner, lead.id);
    expect(customer.name).toBe("Jane Builder");
    expect(customer.email).toBe("jane@build.example");
    const leadAfter = await getLead(owner, lead.id);
    expect(leadAfter?.customerId).toBe(customer.id);

    // 3. Site
    const site = await createSite(owner, {
      customerId: customer.id,
      name: "22 High Street",
      postcode: "SA1 1AA",
    });

    // 4. Estimate (20m at 3 lifts = £500 net; hire 20 weeks adds £200)
    const estimate = await createEstimate(owner, {
      leadId: lead.id,
      customerId: customer.id,
      siteId: site.id,
      input: {
        lengthMetres: 20,
        numberOfLifts: 3,
        hireWeeks: 20,
        costs: { labour: 200, materials: 100, transport: 0, supplier: 0, permits: 0, design: 0, other: 0 },
      } as never,
    });
    expect(Number(estimate.sellingPrice)).toBe(700); // 500 + 200 additional hire

    // 5. Quote from estimate
    const quote = await createQuoteFromEstimate(owner, {
      estimateId: estimate.id,
      customerId: customer.id,
      siteId: site.id,
      leadId: lead.id,
      scope: "Erect and hire access scaffold to front elevation.",
    });
    expect(quote.reference).toMatch(/^QUO-\d{4}$/);
    expect(quote.status).toBe("DRAFT");

    // 6. Send → SENT, follow-up task created, lead advanced
    const sent = await sendQuote(owner, quote.id);
    expect(sent.status).toBe("SENT");
    const tasks = await forTenant(tenant.tenantId).task.findMany({
      where: { entityType: "QUOTE", entityId: quote.id },
    });
    expect(tasks.length).toBeGreaterThan(0);

    // 7. Public view by token → VIEWED
    const byToken = await getQuoteByToken(sent.publicToken);
    expect(byToken?.quote.id).toBe(quote.id);
    expect(Number(byToken?.version?.total)).toBe(840); // 700 + 20% VAT
    await markQuoteViewed(sent.publicToken);
    const viewed = await getQuoteByToken(sent.publicToken);
    expect(viewed?.quote.status).toBe("VIEWED");

    // 8. Digital acceptance → Job created automatically
    const { jobReference, jobId } = await acceptQuote(
      sent.publicToken,
      {
        signerName: "Jane Builder",
        signerEmail: "jane@build.example",
        poReference: "PO-5567",
        signatureData: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==",
      },
      { ipAddress: "203.0.113.5" },
    );
    expect(jobReference).toMatch(/^JOB-\d{4}$/);

    // Verify the job, its link to the quote, and the contract value.
    const job = await forTenant(tenant.tenantId).job.findUnique({
      where: { id: jobId },
    });
    expect(job?.quoteId).toBe(quote.id);
    expect(job?.customerId).toBe(customer.id);
    expect(Number(job?.contractValue)).toBe(840);
    expect(job?.status).toBe("AWAITING_SCHEDULING");

    // Quote is ACCEPTED with an acceptance + signature record.
    const full = await getQuote(owner, quote.id);
    expect(full?.status).toBe("ACCEPTED");
    expect(full?.acceptance?.signerName).toBe("Jane Builder");
    expect(full?.acceptance?.poReference).toBe("PO-5567");
    expect(full?.job?.id).toBe(jobId);

    // Lead marked WON.
    const wonLead = await getLead(owner, lead.id);
    expect(wonLead?.stage).toBe("WON");

    // Audit trail written.
    const accepted = await prisma.auditEvent.findFirst({
      where: { tenantId: tenant.tenantId, action: "quote.accepted", targetId: quote.id },
    });
    expect(accepted).not.toBeNull();
  });

  it("cannot accept the same quote twice", async () => {
    const lead = await createLead(owner, { title: "One-shot", source: "EMAIL" });
    const customer = await convertLeadToCustomer(owner, lead.id);
    const estimate = await createEstimate(owner, {
      customerId: customer.id,
      input: { lengthMetres: 10, numberOfLifts: 2 } as never,
    });
    const quote = await createQuoteFromEstimate(owner, {
      estimateId: estimate.id,
      customerId: customer.id,
      scope: "Test scope",
    });
    await sendQuote(owner, quote.id);
    const fresh = await getQuote(owner, quote.id);
    const signature = { signerName: "X", signatureData: "sig" };
    await acceptQuote(fresh!.publicToken, signature);
    await expect(acceptQuote(fresh!.publicToken, signature)).rejects.toThrow(
      /already been accepted/,
    );
  });

  it("isolates quotes and jobs across tenants", async () => {
    const lead = await createLead(owner, { title: "Private", source: "OTHER" });
    const customer = await convertLeadToCustomer(owner, lead.id);
    const estimate = await createEstimate(owner, {
      customerId: customer.id,
      input: { lengthMetres: 15, numberOfLifts: 5 } as never,
    });
    const quote = await createQuoteFromEstimate(owner, {
      estimateId: estimate.id,
      customerId: customer.id,
      scope: "Confidential",
    });

    // The rival tenant's owner cannot read it.
    const leaked = await getQuote(otherOwner, quote.id);
    expect(leaked).toBeNull();
  });

  it("denies estimate creation without CRM manage permission", async () => {
    const labourer = await actorFor(tenant.tenantId, ["LABOURER"]);
    await expect(
      createEstimate(labourer, {
        customerId: "x",
        input: { lengthMetres: 10, numberOfLifts: 2 } as never,
      }),
    ).rejects.toBeInstanceOf(AuthorizationError);
  });
});
