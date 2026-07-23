/**
 * Role-Based Access Control — role and permission definitions.
 *
 * Roles are stored per-membership as string keys (see Prisma MembershipRole).
 * Permissions are coarse-grained capability strings of the form
 * `<resource>:<action>`. Later phases add more resources; the model here is
 * designed to grow without breaking existing checks.
 *
 * Design notes:
 *  - Owners and directors can see the entire company.
 *  - Supervisors must NOT see company finances unless explicitly granted.
 *  - Workers see only what is relevant to them.
 *  - Customers see only their own organisation's records.
 */

export const ROLE_KEYS = [
  "PLATFORM_SUPER_ADMIN",
  "COMPANY_OWNER",
  "MANAGING_DIRECTOR",
  "CONTRACTS_MANAGER",
  "OPERATIONS_MANAGER",
  "COMMERCIAL_MANAGER",
  "HEALTH_SAFETY_MANAGER",
  "OFFICE_ADMINISTRATOR",
  "PAYROLL_ACCOUNTS",
  "YARD_MANAGER",
  "FLEET_MANAGER",
  "SUPERVISOR",
  "ADVANCED_SCAFFOLDER",
  "SCAFFOLDER",
  "APPRENTICE",
  "LABOURER",
  "CUSTOMER",
] as const;

export type RoleKey = (typeof ROLE_KEYS)[number];

export function isRoleKey(value: string): value is RoleKey {
  return (ROLE_KEYS as readonly string[]).includes(value);
}

/**
 * Permissions are capability strings. `*` inside a resource segment is a
 * wildcard handled by `hasPermission`. Keep these stable — they are the
 * contract every API route and UI guard depends on.
 */
export const PERMISSIONS = {
  // Company-wide visibility (dashboards, cross-module read).
  COMPANY_VIEW_ALL: "company:view_all",
  // Financial data (revenue, profit, invoices, payroll).
  FINANCE_VIEW: "finance:view",
  FINANCE_MANAGE: "finance:manage",
  // Health & safety records (RAMS, inspections, handovers).
  SAFETY_VIEW: "safety:view",
  SAFETY_MANAGE: "safety:manage",
  SAFETY_APPROVE: "safety:approve",
  // Jobs & scheduling.
  JOB_VIEW: "job:view",
  JOB_MANAGE: "job:manage",
  JOB_VIEW_ASSIGNED: "job:view_assigned",
  // CRM / sales.
  CRM_VIEW: "crm:view",
  CRM_MANAGE: "crm:manage",
  // Workforce / HR.
  WORKFORCE_VIEW: "workforce:view",
  WORKFORCE_MANAGE: "workforce:manage",
  // Yard, stock, fleet.
  YARD_MANAGE: "yard:manage",
  FLEET_MANAGE: "fleet:manage",
  // Worker self-service (clock in, sign RAMS, upload photos).
  SELF_SERVICE: "self:service",
  // Customer portal.
  CUSTOMER_PORTAL: "customer:portal",
  // Tenant administration (users, roles, settings).
  TENANT_ADMIN: "tenant:admin",
  // Platform administration (cross-tenant, super admin only).
  PLATFORM_ADMIN: "platform:admin",
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

const P = PERMISSIONS;

/**
 * Map each role to its granted permissions. This is the single source of
 * truth for authorisation. Managers get broad company visibility; workers get
 * only self-service and their assigned jobs; customers get only the portal.
 */
export const ROLE_PERMISSIONS: Record<RoleKey, Permission[]> = {
  PLATFORM_SUPER_ADMIN: [P.PLATFORM_ADMIN],

  COMPANY_OWNER: [
    P.COMPANY_VIEW_ALL, P.FINANCE_VIEW, P.FINANCE_MANAGE,
    P.SAFETY_VIEW, P.SAFETY_MANAGE, P.SAFETY_APPROVE,
    P.JOB_VIEW, P.JOB_MANAGE, P.CRM_VIEW, P.CRM_MANAGE,
    P.WORKFORCE_VIEW, P.WORKFORCE_MANAGE, P.YARD_MANAGE, P.FLEET_MANAGE,
    P.TENANT_ADMIN,
  ],

  MANAGING_DIRECTOR: [
    P.COMPANY_VIEW_ALL, P.FINANCE_VIEW, P.FINANCE_MANAGE,
    P.SAFETY_VIEW, P.SAFETY_MANAGE, P.SAFETY_APPROVE,
    P.JOB_VIEW, P.JOB_MANAGE, P.CRM_VIEW, P.CRM_MANAGE,
    P.WORKFORCE_VIEW, P.WORKFORCE_MANAGE, P.YARD_MANAGE, P.FLEET_MANAGE,
    P.TENANT_ADMIN,
  ],

  CONTRACTS_MANAGER: [
    P.COMPANY_VIEW_ALL, P.JOB_VIEW, P.JOB_MANAGE,
    P.CRM_VIEW, P.CRM_MANAGE, P.SAFETY_VIEW, P.WORKFORCE_VIEW,
  ],

  OPERATIONS_MANAGER: [
    P.COMPANY_VIEW_ALL, P.JOB_VIEW, P.JOB_MANAGE, P.SAFETY_VIEW,
    P.SAFETY_MANAGE, P.WORKFORCE_VIEW, P.WORKFORCE_MANAGE,
    P.YARD_MANAGE, P.FLEET_MANAGE,
  ],

  COMMERCIAL_MANAGER: [
    P.COMPANY_VIEW_ALL, P.FINANCE_VIEW, P.FINANCE_MANAGE,
    P.CRM_VIEW, P.CRM_MANAGE, P.JOB_VIEW,
  ],

  HEALTH_SAFETY_MANAGER: [
    P.COMPANY_VIEW_ALL, P.SAFETY_VIEW, P.SAFETY_MANAGE, P.SAFETY_APPROVE,
    P.JOB_VIEW, P.WORKFORCE_VIEW,
  ],

  OFFICE_ADMINISTRATOR: [
    P.JOB_VIEW, P.JOB_MANAGE, P.CRM_VIEW, P.CRM_MANAGE,
    P.SAFETY_VIEW, P.WORKFORCE_VIEW, P.WORKFORCE_MANAGE,
  ],

  PAYROLL_ACCOUNTS: [
    P.FINANCE_VIEW, P.FINANCE_MANAGE, P.WORKFORCE_VIEW,
  ],

  YARD_MANAGER: [P.YARD_MANAGE, P.JOB_VIEW],

  FLEET_MANAGER: [P.FLEET_MANAGE, P.JOB_VIEW],

  // Supervisors: team jobs + safety management, but NO finance by default.
  SUPERVISOR: [
    P.JOB_VIEW, P.JOB_MANAGE, P.SAFETY_VIEW, P.SAFETY_MANAGE,
    P.WORKFORCE_VIEW, P.SELF_SERVICE,
  ],

  ADVANCED_SCAFFOLDER: [P.JOB_VIEW_ASSIGNED, P.SAFETY_VIEW, P.SELF_SERVICE],
  SCAFFOLDER: [P.JOB_VIEW_ASSIGNED, P.SAFETY_VIEW, P.SELF_SERVICE],
  APPRENTICE: [P.JOB_VIEW_ASSIGNED, P.SAFETY_VIEW, P.SELF_SERVICE],
  LABOURER: [P.JOB_VIEW_ASSIGNED, P.SELF_SERVICE],

  CUSTOMER: [P.CUSTOMER_PORTAL],
};

/** Human-readable labels for UI. */
export const ROLE_LABELS: Record<RoleKey, string> = {
  PLATFORM_SUPER_ADMIN: "Platform Super Admin",
  COMPANY_OWNER: "Company Owner",
  MANAGING_DIRECTOR: "Managing Director",
  CONTRACTS_MANAGER: "Contracts Manager",
  OPERATIONS_MANAGER: "Operations Manager",
  COMMERCIAL_MANAGER: "Commercial Manager",
  HEALTH_SAFETY_MANAGER: "Health and Safety Manager",
  OFFICE_ADMINISTRATOR: "Office Administrator",
  PAYROLL_ACCOUNTS: "Payroll / Accounts",
  YARD_MANAGER: "Yard Manager",
  FLEET_MANAGER: "Fleet Manager",
  SUPERVISOR: "Supervisor",
  ADVANCED_SCAFFOLDER: "Advanced Scaffolder",
  SCAFFOLDER: "Scaffolder",
  APPRENTICE: "Apprentice",
  LABOURER: "Labourer",
  CUSTOMER: "Customer",
};
