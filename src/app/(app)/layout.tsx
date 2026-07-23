import { redirect } from "next/navigation";
import { getCurrentActor } from "@/server/auth/current";
import { hasPermission } from "@/server/rbac/authorize";
import { PERMISSIONS, type Permission } from "@/server/rbac/roles";
import { AppNav, type NavGroup } from "./AppNav";

interface RawItem {
  href: string;
  label: string;
  permission?: Permission;
}

const GROUPS: { title: string; items: RawItem[] }[] = [
  {
    title: "Overview",
    items: [
      { href: "/dashboard", label: "Dashboard" },
      { href: "/operations", label: "Live Ops", permission: PERMISSIONS.JOB_VIEW },
    ],
  },
  {
    title: "Sales",
    items: [
      { href: "/leads", label: "Leads", permission: PERMISSIONS.CRM_VIEW },
      { href: "/customers", label: "Customers", permission: PERMISSIONS.CRM_VIEW },
      { href: "/estimates", label: "Estimates", permission: PERMISSIONS.CRM_VIEW },
      { href: "/quotes", label: "Quotes", permission: PERMISSIONS.CRM_VIEW },
    ],
  },
  {
    title: "Operations",
    items: [
      { href: "/jobs", label: "Jobs", permission: PERMISSIONS.JOB_VIEW },
      { href: "/supervisor", label: "My Jobs", permission: PERMISSIONS.SELF_SERVICE },
      { href: "/planning", label: "Planning", permission: PERMISSIONS.JOB_VIEW },
      { href: "/workers", label: "Workers", permission: PERMISSIONS.WORKFORCE_VIEW },
      { href: "/attendance", label: "Attendance", permission: PERMISSIONS.JOB_VIEW },
      { href: "/tasks", label: "Tasks", permission: PERMISSIONS.CRM_VIEW },
    ],
  },
  {
    title: "Safety & Compliance",
    items: [
      { href: "/scaffolds", label: "Scaffold Register", permission: PERMISSIONS.SAFETY_VIEW },
      { href: "/compliance", label: "Compliance", permission: PERMISSIONS.SAFETY_VIEW },
    ],
  },
  {
    title: "Yard & Fleet",
    items: [
      { href: "/yard", label: "Yard & Stock", permission: PERMISSIONS.JOB_VIEW },
      { href: "/loadsheets", label: "Load Sheets", permission: PERMISSIONS.JOB_VIEW },
      { href: "/fleet", label: "Fleet", permission: PERMISSIONS.JOB_VIEW },
      { href: "/plant", label: "Plant", permission: PERMISSIONS.JOB_VIEW },
      { href: "/procurement", label: "Procurement", permission: PERMISSIONS.JOB_VIEW },
    ],
  },
  {
    title: "Admin",
    items: [
      { href: "/audit", label: "Audit History", permission: PERMISSIONS.COMPANY_VIEW_ALL },
      { href: "/settings", label: "Settings", permission: PERMISSIONS.TENANT_ADMIN },
    ],
  },
];

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const actor = await getCurrentActor();
  if (!actor) redirect("/login");

  const groups: NavGroup[] = GROUPS.map((g) => ({
    title: g.title,
    items: g.items
      .filter((i) => !i.permission || hasPermission(actor, i.permission))
      .map((i) => ({ href: i.href, label: i.label })),
  })).filter((g) => g.items.length > 0);

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6 lg:flex-row">
        <AppNav groups={groups} tenantName={actor.tenantName ?? "Platform"} fullName={actor.fullName} />
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
