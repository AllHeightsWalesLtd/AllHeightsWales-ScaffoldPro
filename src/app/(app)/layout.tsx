import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentActor } from "@/server/auth/current";
import { hasPermission } from "@/server/rbac/authorize";
import { PERMISSIONS } from "@/server/rbac/roles";
import { logoutAction } from "./dashboard/actions";

interface NavItem {
  href: string;
  label: string;
  permission?: (typeof PERMISSIONS)[keyof typeof PERMISSIONS];
}

const NAV: NavItem[] = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/leads", label: "Leads", permission: PERMISSIONS.CRM_VIEW },
  { href: "/customers", label: "Customers", permission: PERMISSIONS.CRM_VIEW },
  { href: "/estimates", label: "Estimates", permission: PERMISSIONS.CRM_VIEW },
  { href: "/quotes", label: "Quotes", permission: PERMISSIONS.CRM_VIEW },
  { href: "/operations", label: "Live Ops", permission: PERMISSIONS.JOB_VIEW },
  { href: "/jobs", label: "Jobs", permission: PERMISSIONS.JOB_VIEW },
  { href: "/supervisor", label: "My Jobs", permission: PERMISSIONS.SELF_SERVICE },
  { href: "/planning", label: "Planning", permission: PERMISSIONS.JOB_VIEW },
  { href: "/workers", label: "Workers", permission: PERMISSIONS.WORKFORCE_VIEW },
  { href: "/yard", label: "Yard & Stock", permission: PERMISSIONS.JOB_VIEW },
  { href: "/loadsheets", label: "Load Sheets", permission: PERMISSIONS.JOB_VIEW },
  { href: "/fleet", label: "Fleet", permission: PERMISSIONS.JOB_VIEW },
  { href: "/plant", label: "Plant", permission: PERMISSIONS.JOB_VIEW },
  { href: "/procurement", label: "Procurement", permission: PERMISSIONS.JOB_VIEW },
  { href: "/attendance", label: "Attendance", permission: PERMISSIONS.JOB_VIEW },
  { href: "/scaffolds", label: "Scaffolds", permission: PERMISSIONS.SAFETY_VIEW },
  { href: "/compliance", label: "Compliance", permission: PERMISSIONS.SAFETY_VIEW },
  { href: "/tasks", label: "Tasks", permission: PERMISSIONS.CRM_VIEW },
  { href: "/settings/pricing", label: "Pricing", permission: PERMISSIONS.TENANT_ADMIN },
];

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const actor = await getCurrentActor();
  if (!actor) redirect("/login");

  const items = NAV.filter(
    (i) => !i.permission || hasPermission(actor, i.permission),
  );

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6 lg:flex-row">
        <aside className="lg:w-56 lg:flex-shrink-0">
          <div className="mb-5">
            <Link href="/dashboard" className="text-lg font-bold tracking-tight">
              ScaffoldOS
            </Link>
            <p className="truncate text-xs text-slate-500">
              {actor.tenantName ?? "Platform"}
            </p>
          </div>
          <nav className="flex flex-wrap gap-1 lg:flex-col">
            {items.map((i) => (
              <Link
                key={i.href}
                href={i.href}
                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-white hover:text-brand-700"
              >
                {i.label}
              </Link>
            ))}
          </nav>
          <form action={logoutAction} className="mt-4">
            <button
              type="submit"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-left text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Sign out ({actor.fullName})
            </button>
          </form>
        </aside>
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
