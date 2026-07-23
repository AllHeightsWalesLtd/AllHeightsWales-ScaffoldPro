import { PERMISSIONS, type Permission } from "@/server/rbac/roles";

/**
 * Quick actions surfaced on the dashboard. Each requires a permission; the
 * dashboard only renders those the actor is allowed to use. Actions whose
 * destination exists now link to it; those arriving in a later phase are shown
 * as "coming soon" rather than as a dead button.
 */
export interface QuickAction {
  key: string;
  label: string;
  permission: Permission;
  href?: string;
  phase: number;
}

export const QUICK_ACTIONS: QuickAction[] = [
  { key: "new-lead", label: "New lead", permission: PERMISSIONS.CRM_MANAGE, href: "/leads/new", phase: 2 },
  { key: "new-customer", label: "New customer", permission: PERMISSIONS.CRM_MANAGE, href: "/customers/new", phase: 2 },
  { key: "new-estimate", label: "New estimate", permission: PERMISSIONS.CRM_MANAGE, href: "/estimates/new", phase: 2 },
  { key: "view-quotes", label: "Quotes", permission: PERMISSIONS.CRM_VIEW, href: "/quotes", phase: 2 },
  { key: "view-jobs", label: "Jobs", permission: PERMISSIONS.JOB_VIEW, href: "/jobs", phase: 2 },
  { key: "new-rams", label: "New RAMS", permission: PERMISSIONS.SAFETY_MANAGE, phase: 4 },
  { key: "new-inspection", label: "New inspection", permission: PERMISSIONS.SAFETY_MANAGE, phase: 4 },
  { key: "new-invoice", label: "New invoice", permission: PERMISSIONS.FINANCE_MANAGE, phase: 6 },
  { key: "add-worker", label: "Add worker", permission: PERMISSIONS.WORKFORCE_MANAGE, phase: 3 },
  { key: "report-defect", label: "Report vehicle defect", permission: PERMISSIONS.SELF_SERVICE, phase: 5 },
];
