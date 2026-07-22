import { PERMISSIONS, type Permission } from "@/server/rbac/roles";

/**
 * Quick actions surfaced on the dashboard. Each requires a permission; the
 * dashboard only renders those the actor is allowed to use. `phase` marks the
 * build phase that delivers the action's destination — until then the tile is
 * shown as "coming soon" rather than as a dead button.
 */
export interface QuickAction {
  key: string;
  label: string;
  permission: Permission;
  phase: number;
}

export const QUICK_ACTIONS: QuickAction[] = [
  { key: "new-lead", label: "New lead", permission: PERMISSIONS.CRM_MANAGE, phase: 2 },
  { key: "new-customer", label: "New customer", permission: PERMISSIONS.CRM_MANAGE, phase: 2 },
  { key: "new-estimate", label: "New estimate", permission: PERMISSIONS.CRM_MANAGE, phase: 2 },
  { key: "new-quote", label: "New quote", permission: PERMISSIONS.CRM_MANAGE, phase: 2 },
  { key: "new-job", label: "New job", permission: PERMISSIONS.JOB_MANAGE, phase: 3 },
  { key: "new-rams", label: "New RAMS", permission: PERMISSIONS.SAFETY_MANAGE, phase: 4 },
  { key: "new-inspection", label: "New inspection", permission: PERMISSIONS.SAFETY_MANAGE, phase: 4 },
  { key: "new-invoice", label: "New invoice", permission: PERMISSIONS.FINANCE_MANAGE, phase: 6 },
  { key: "add-worker", label: "Add worker", permission: PERMISSIONS.WORKFORCE_MANAGE, phase: 3 },
  { key: "report-defect", label: "Report vehicle defect", permission: PERMISSIONS.SELF_SERVICE, phase: 5 },
];
