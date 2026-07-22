/**
 * Prisma client + tenant-isolation extension.
 *
 * The core safety guarantee of ScaffoldOS is that one company can never see
 * another company's data. Rather than relying on every query author to
 * remember a `where: { tenantId }` clause, we inject it automatically at the
 * data-access layer.
 *
 * Usage:
 *   - `prisma`            — the raw, UNSCOPED client. Only for auth/bootstrap
 *                           code that must look across tenants (login, session
 *                           resolution, platform admin). Never expose to
 *                           feature modules directly.
 *   - `forTenant(id)`     — a client where every query against a tenant-owned
 *                           model is automatically filtered to that tenant, and
 *                           every create automatically stamps the tenantId.
 */

import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

/**
 * Models that carry a `tenantId` and must be isolated. As feature phases add
 * models (Lead, Customer, Job, Scaffold, …) add their model names here so they
 * are automatically isolated. Models NOT listed are treated as global
 * (User, Session) or as the tenant root (Tenant) and are handled explicitly by
 * trusted bootstrap code.
 */
export const TENANT_SCOPED_MODELS = new Set<string>([
  "Membership",
  "AuditEvent",
]);

/** Write operations that place the tenantId inside `data`. */
const CREATE_OPS = new Set(["create", "createMany", "createManyAndReturn"]);
/** Read/write operations that place the tenantId inside `where`. */
const WHERE_OPS = new Set([
  "findMany",
  "findFirst",
  "findFirstOrThrow",
  "updateMany",
  "deleteMany",
  "count",
  "aggregate",
  "groupBy",
]);
/** Unique reads: tenantId cannot go in `where` (unique constraints only), so
 * we post-verify the returned row belongs to the tenant. */
const UNIQUE_READ_OPS = new Set(["findUnique", "findUniqueOrThrow"]);
/** Unique writes: we pre-scope with a findFirst-style guard via `where`. */
const UNIQUE_WRITE_OPS = new Set(["update", "delete", "upsert"]);

function mergeWhere(where: unknown, tenantId: string): Record<string, unknown> {
  const base = (where ?? {}) as Record<string, unknown>;
  // AND the tenant filter so any caller-supplied conditions still apply and
  // cannot be used to escape the tenant boundary.
  return { AND: [base, { tenantId }] };
}

/**
 * Returns a Prisma client scoped to a single tenant. All queries against
 * tenant-owned models are automatically constrained to `tenantId`.
 */
export function forTenant(tenantId: string) {
  if (!tenantId) throw new Error("forTenant requires a tenantId");

  return prisma.$extends({
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (!model || !TENANT_SCOPED_MODELS.has(model)) {
            return query(args);
          }

          const a = (args ?? {}) as Record<string, unknown>;

          if (CREATE_OPS.has(operation)) {
            if (operation === "create" || operation === "createManyAndReturn") {
              // no-op fallthrough handled below per shape
            }
            if ("data" in a && Array.isArray(a.data)) {
              a.data = a.data.map((d) => ({ ...(d as object), tenantId }));
            } else if ("data" in a) {
              a.data = { ...(a.data as object), tenantId };
            }
            return query(a);
          }

          if (WHERE_OPS.has(operation)) {
            a.where = mergeWhere(a.where, tenantId);
            return query(a);
          }

          if (UNIQUE_WRITE_OPS.has(operation)) {
            // Constrain the unique target to this tenant. If the row belongs to
            // another tenant the operation matches nothing / errors, which is
            // exactly the isolation we want.
            a.where = mergeWhere(a.where, tenantId);
            if (operation === "upsert" && "create" in a) {
              a.create = { ...(a.create as object), tenantId };
            }
            return query(a);
          }

          if (UNIQUE_READ_OPS.has(operation)) {
            const result = (await query(a)) as { tenantId?: string } | null;
            if (result && result.tenantId !== tenantId) {
              if (operation === "findUniqueOrThrow") {
                throw new Error("Record not found");
              }
              return null;
            }
            return result;
          }

          return query(a);
        },
      },
    },
  });
}

export type TenantClient = ReturnType<typeof forTenant>;
