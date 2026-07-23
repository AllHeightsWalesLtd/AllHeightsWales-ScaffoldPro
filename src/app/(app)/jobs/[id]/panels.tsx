"use client";

import { useActionState, useState } from "react";
import {
  scheduleJobAction,
  allocateCrewAction,
  allocateVehicleAction,
  addPhotoAction,
  type JobActionState,
} from "./actions";
import { SubmitButton, FormError } from "@/components/ui";

interface Emp { id: string; name: string; role: string }
interface Veh { id: string; label: string }

function Warnings({ state }: { state: JobActionState }) {
  if (!state.warnings || state.warnings.length === 0) return null;
  return (
    <div className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
      <p className="font-semibold">Allocated with warnings:</p>
      <ul className="mt-1 list-disc pl-4">
        {state.warnings.map((w, i) => <li key={i}>{w}</li>)}
      </ul>
    </div>
  );
}

function toLocalInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function SchedulePanel({
  jobId,
  supervisors,
  defaultStart,
  defaultEnd,
  defaultSupervisorId,
  defaultPriority,
}: {
  jobId: string;
  supervisors: Emp[];
  defaultStart?: string | null;
  defaultEnd?: string | null;
  defaultSupervisorId?: string | null;
  defaultPriority: string;
}) {
  const [state, action] = useActionState<JobActionState, FormData>(scheduleJobAction, {});
  const now = new Date();
  const start = defaultStart ?? toLocalInput(now);
  const end = defaultEnd ?? toLocalInput(new Date(now.getTime() + 3 * 86400_000));
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="jobId" value={jobId} />
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">Start</span>
          <input type="datetime-local" name="scheduledStart" defaultValue={start} required
            className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">End</span>
          <input type="datetime-local" name="scheduledEnd" defaultValue={end} required
            className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">Supervisor</span>
          <select name="supervisorEmployeeId" defaultValue={defaultSupervisorId ?? ""}
            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm">
            <option value="">— None —</option>
            {supervisors.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">Priority</span>
          <select name="priority" defaultValue={defaultPriority}
            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm">
            {["LOW", "NORMAL", "HIGH", "URGENT"].map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
      </div>
      <FormError message={state.error} />
      <SubmitButton>Schedule job</SubmitButton>
    </form>
  );
}

export function CrewAllocatePanel({ jobId, employees }: { jobId: string; employees: Emp[] }) {
  const [state, action] = useActionState<JobActionState, FormData>(allocateCrewAction, {});
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="jobId" value={jobId} />
      <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2">
        {employees.length === 0 ? (
          <p className="text-xs text-slate-400">No workers yet — add some under Workers.</p>
        ) : employees.map((e) => (
          <label key={e.id} className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="employeeId" value={e.id} />
            <span>{e.name}</span>
            <span className="text-xs text-slate-400">{e.role}</span>
          </label>
        ))}
      </div>
      <FormError message={state.error} />
      <Warnings state={state} />
      <SubmitButton variant="secondary">Allocate selected</SubmitButton>
    </form>
  );
}

export function VehicleAllocatePanel({ jobId, vehicles }: { jobId: string; vehicles: Veh[] }) {
  const [state, action] = useActionState<JobActionState, FormData>(allocateVehicleAction, {});
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="jobId" value={jobId} />
      <select name="vehicleId" className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm">
        <option value="">— Select vehicle —</option>
        {vehicles.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
      </select>
      <SubmitButton variant="secondary">Allocate</SubmitButton>
      <div className="w-full"><FormError message={state.error} /><Warnings state={state} /></div>
    </form>
  );
}

export function PhotoUploader({ jobId }: { jobId: string }) {
  const [dataUrl, setDataUrl] = useState("");
  const [name, setName] = useState("");

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setName(file.name);
    const reader = new FileReader();
    reader.onload = () => setDataUrl(String(reader.result));
    reader.readAsDataURL(file);
  }

  return (
    <form action={addPhotoAction} className="space-y-2">
      <input type="hidden" name="jobId" value={jobId} />
      <input type="hidden" name="url" value={dataUrl} />
      <input type="file" accept="image/*" onChange={onFile}
        className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-sm" />
      {dataUrl ? (
        <>
          <input name="caption" placeholder="Caption (optional)" defaultValue={name}
            className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
          <SubmitButton variant="secondary">Upload photo</SubmitButton>
        </>
      ) : null}
    </form>
  );
}
