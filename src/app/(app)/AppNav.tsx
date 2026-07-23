"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { logoutAction } from "./dashboard/actions";

export interface NavLink {
  href: string;
  label: string;
}
export interface NavGroup {
  title: string;
  items: NavLink[];
}

export function AppNav({
  groups,
  tenantName,
  fullName,
}: {
  groups: NavGroup[];
  tenantName: string;
  fullName: string;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  const isActive = (href: string) =>
    pathname === href || (href !== "/dashboard" && pathname.startsWith(href + "/")) ||
    (href !== "/dashboard" && pathname.startsWith(href));

  const nav = (
    <nav className="space-y-4">
      {groups.map((g) => (
        <div key={g.title}>
          <p className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">{g.title}</p>
          <div className="flex flex-col">
            {g.items.map((i) => (
              <Link
                key={i.href}
                href={i.href}
                onClick={() => setOpen(false)}
                className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                  isActive(i.href)
                    ? "bg-brand-600 text-white"
                    : "text-slate-700 hover:bg-white hover:text-brand-700"
                }`}
              >
                {i.label}
              </Link>
            ))}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <>
      {/* Mobile top bar */}
      <div className="sticky top-0 z-20 mb-4 flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm lg:hidden">
        <div>
          <Link href="/dashboard" className="text-base font-bold tracking-tight">ScaffoldOS</Link>
          <p className="truncate text-xs text-slate-500">{tenantName}</p>
        </div>
        <button
          type="button"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium"
        >
          {open ? "Close" : "Menu"}
        </button>
      </div>

      {/* Mobile drawer */}
      {open ? (
        <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-3 lg:hidden">
          {nav}
          <form action={logoutAction} className="mt-4">
            <button type="submit" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-left text-sm font-medium text-slate-600">
              Sign out ({fullName})
            </button>
          </form>
        </div>
      ) : null}

      {/* Desktop sidebar */}
      <aside className="hidden lg:block lg:w-56 lg:flex-shrink-0">
        <div className="mb-5">
          <Link href="/dashboard" className="text-lg font-bold tracking-tight">ScaffoldOS</Link>
          <p className="truncate text-xs text-slate-500">{tenantName}</p>
        </div>
        {nav}
        <form action={logoutAction} className="mt-5">
          <button type="submit" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-left text-sm font-medium text-slate-600 hover:bg-slate-50">
            Sign out ({fullName})
          </button>
        </form>
      </aside>
    </>
  );
}
