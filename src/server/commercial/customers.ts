/**
 * Customer, contact, and site services. All reads/writes go through the
 * tenant-scoped client and are permission-gated.
 */

import { z } from "zod";
import { forTenant } from "@/server/db/client";
import { authorize, type ActorContext } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { recordAudit } from "@/server/audit/log";
import { nextReference } from "./references";

export const customerInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  email: z.string().trim().email().optional().or(z.literal("")),
  phone: z.string().trim().optional(),
  addressLine1: z.string().trim().optional(),
  addressLine2: z.string().trim().optional(),
  city: z.string().trim().optional(),
  postcode: z.string().trim().optional(),
  vatNumber: z.string().trim().optional(),
});
export type CustomerInput = z.infer<typeof customerInputSchema>;

function clean<T extends Record<string, unknown>>(obj: T): T {
  const out = { ...obj };
  for (const k of Object.keys(out)) {
    if (out[k] === "") (out as Record<string, unknown>)[k] = null;
  }
  return out;
}

export async function createCustomer(actor: ActorContext, input: CustomerInput) {
  authorize(actor, PERMISSIONS.CRM_MANAGE);
  const tenantId = actor.tenantId!;
  const data = clean(customerInputSchema.parse(input));
  const reference = await nextReference(tenantId, "CUSTOMER");
  const db = forTenant(tenantId);
  const customer = await db.customer.create({
    data: { ...data, tenantId, reference },
  });
  await recordAudit({
    action: "customer.created",
    tenantId,
    actorId: actor.userId,
    targetType: "CUSTOMER",
    targetId: customer.id,
  });
  return customer;
}

export async function updateCustomer(
  actor: ActorContext,
  id: string,
  input: CustomerInput,
) {
  authorize(actor, PERMISSIONS.CRM_MANAGE);
  const tenantId = actor.tenantId!;
  const data = clean(customerInputSchema.parse(input));
  const db = forTenant(tenantId);
  const customer = await db.customer.update({ where: { id }, data });
  await recordAudit({
    action: "customer.updated",
    tenantId,
    actorId: actor.userId,
    targetType: "CUSTOMER",
    targetId: id,
  });
  return customer;
}

export async function listCustomers(actor: ActorContext) {
  authorize(actor, PERMISSIONS.CRM_VIEW);
  const db = forTenant(actor.tenantId!);
  return db.customer.findMany({
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { sites: true, contacts: true, jobs: true } } },
  });
}

export async function getCustomer(actor: ActorContext, id: string) {
  authorize(actor, PERMISSIONS.CRM_VIEW);
  const db = forTenant(actor.tenantId!);
  return db.customer.findUnique({
    where: { id },
    include: {
      contacts: { orderBy: { isPrimary: "desc" } },
      sites: { orderBy: { createdAt: "desc" } },
      quotes: { orderBy: { createdAt: "desc" }, take: 10 },
      jobs: { orderBy: { createdAt: "desc" }, take: 10 },
    },
  });
}

// --- Contacts ---

export const contactInputSchema = z.object({
  customerId: z.string().optional(),
  name: z.string().trim().min(1, "Name is required"),
  jobTitle: z.string().trim().optional(),
  email: z.string().trim().email().optional().or(z.literal("")),
  phone: z.string().trim().optional(),
  isPrimary: z.boolean().default(false),
});
export type ContactInput = z.infer<typeof contactInputSchema>;

export async function createContact(actor: ActorContext, input: ContactInput) {
  authorize(actor, PERMISSIONS.CRM_MANAGE);
  const tenantId = actor.tenantId!;
  const db = forTenant(tenantId);
  const data = clean(contactInputSchema.parse(input));
  const contact = await db.contact.create({ data: { ...data, tenantId } });
  await recordAudit({
    action: "contact.created",
    tenantId: actor.tenantId,
    actorId: actor.userId,
    targetType: "CONTACT",
    targetId: contact.id,
  });
  return contact;
}

// --- Sites ---

export const siteInputSchema = z.object({
  customerId: z.string().optional(),
  name: z.string().trim().min(1, "Site name is required"),
  addressLine1: z.string().trim().optional(),
  addressLine2: z.string().trim().optional(),
  city: z.string().trim().optional(),
  postcode: z.string().trim().optional(),
  accessNotes: z.string().trim().optional(),
});
export type SiteInput = z.infer<typeof siteInputSchema>;

export async function createSite(actor: ActorContext, input: SiteInput) {
  authorize(actor, PERMISSIONS.CRM_MANAGE);
  const tenantId = actor.tenantId!;
  const db = forTenant(tenantId);
  const data = clean(siteInputSchema.parse(input));
  const site = await db.site.create({ data: { ...data, tenantId } });
  await recordAudit({
    action: "site.created",
    tenantId: actor.tenantId,
    actorId: actor.userId,
    targetType: "SITE",
    targetId: site.id,
  });
  return site;
}

export async function listSites(actor: ActorContext, customerId?: string) {
  authorize(actor, PERMISSIONS.CRM_VIEW);
  const db = forTenant(actor.tenantId!);
  return db.site.findMany({
    where: customerId ? { customerId } : undefined,
    orderBy: { createdAt: "desc" },
    include: { customer: { select: { name: true } } },
  });
}
