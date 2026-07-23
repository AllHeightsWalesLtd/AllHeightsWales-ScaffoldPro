import { notFound } from "next/navigation";
import { getScaffoldByToken } from "@/server/safety/scaffold";
import { formatDate, humanize } from "@/lib/format";

export const metadata = { title: "Scaffold status — ScaffoldOS" };

/** Public QR view — reveals only safe, approved information. */
export default async function PublicScaffoldPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const s = await getScaffoldByToken(token);
  if (!s) notFound();
  const brand = s.brandColor ?? "#2563eb";

  return (
    <main className="min-h-screen bg-slate-100 py-8">
      <div className="mx-auto max-w-md px-4">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="px-6 py-5 text-white" style={{ backgroundColor: brand }}>
            <p className="text-lg font-bold">{s.company}</p>
            <p className="text-xs opacity-90">Scaffold status</p>
          </div>
          <div className="space-y-4 p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-400">Reference</p>
                <p className="font-mono font-semibold">{s.reference}</p>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-sm font-semibold ${
                  s.status === "DISMANTLED"
                    ? "bg-slate-100 text-slate-600"
                    : s.compliant
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-red-100 text-red-700"
                }`}
              >
                {s.status === "DISMANTLED" ? "Removed — off hire" : s.compliant ? "Safe to use" : "Do not use — contact office"}
              </span>
            </div>

            <dl className="grid grid-cols-2 gap-y-3 text-sm">
              <Item label="Type" value={s.scaffoldType ?? "—"} />
              <Item label="Status" value={humanize(s.status)} />
              <Item label="Location" value={s.address ?? "—"} />
              <Item label="Erected" value={formatDate(s.erectedAt)} />
              <Item label="Last inspection" value={s.lastInspectionAt ? formatDate(s.lastInspectionAt) : "Pending"} />
              <Item label="Next inspection due" value={s.nextInspectionDue ? formatDate(s.nextInspectionDue) : "—"} />
            </dl>

            <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
              This scaffold is monitored digitally. If you have any safety concern,
              do not use the scaffold and contact {s.company} immediately.
            </p>
          </div>
        </div>
        <p className="mt-4 text-center text-xs text-slate-400">Powered by ScaffoldOS</p>
      </div>
    </main>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
