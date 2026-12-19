import type { ReactNode } from "react";

function Bar({ className }: { className: string }) {
  return <div className={`rounded-md bg-[#dde8ec] ${className}`} />;
}

function Loading({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="status" aria-label={`Loading ${label}`}>
      <div aria-hidden="true" className="motion-safe:animate-pulse">{children}</div>
    </div>
  );
}

export function MapSkeleton({ overlay = false }: { overlay?: boolean }) {
  return (
    <div className={`overflow-hidden bg-[#eaf1f3] ${overlay ? "absolute inset-0 z-[1200]" :
      "relative h-[calc(100vh-12rem)] min-h-[480px] rounded-2xl border border-slate-200"}`}>
      <div role="status" aria-label="Loading Panay live map" className="absolute inset-0">
        <div className="absolute left-4 top-4 flex h-10 w-28 items-center gap-2 rounded-xl bg-white p-2">
          <Bar className="size-5" />
          <Bar className="h-3 w-14" />
        </div>
        <div className="absolute right-3 top-4 space-y-2">
          {[0, 1, 2, 3].map(i => <div key={i} className="size-9 rounded-lg bg-white" />)}
        </div>
        <div className="absolute inset-0 grid place-content-center justify-items-center gap-4">
          <svg aria-hidden="true" className="size-16 text-[#305667] motion-safe:animate-pulse" viewBox="0 0 48 48" fill="none"
            stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round">
            <path d="m5 11 13-6 12 6 13-6v32l-13 6-12-6-13 6ZM18 5v32m12-26v32" />
          </svg>
          <div className="text-sm font-semibold text-[#305667]">Loading Panay live map…</div>
        </div>
        <div className="absolute bottom-8 right-4 flex w-3/4 max-w-80 gap-2 rounded-xl bg-white p-3">
          {[0, 1, 2, 3].map(i => <Bar key={i} className="h-4 flex-1" />)}
        </div>
      </div>
    </div>
  );
}

export function TelemetrySkeleton() {
  return (
    <Loading label="fleet telemetry">
      <div className="space-y-2">
        {[0, 1, 2].map(i => (
          <div key={i} className="space-y-3 rounded-lg border border-[#d8d8d3] p-3">
            <div className="flex justify-between"><Bar className="h-4 w-20" /><Bar className="h-4 w-16" /></div>
            <Bar className="h-3 w-2/3" />
            <Bar className="h-3 w-full" />
            <Bar className="h-3 w-1/2" />
          </div>
        ))}
      </div>
    </Loading>
  );
}

const labels = {
  fleet: "Fleet Management",
  routes: "Routes & Schedules",
  drivers: "Driver Management",
  reports: "Reports & Analytics",
};

export default function PortalSkeleton({ feature }: { feature: keyof typeof labels }) {
  const panel = "rounded-xl border border-[#d8d8d3] bg-white";
  return (
    <Loading label={labels[feature]}>
      <div className={feature === "fleet" ? "space-y-5" : "space-y-6"}>
        <div className="flex flex-wrap items-center gap-3">
          <Bar className="h-7 w-52 max-w-full" />
          {feature === "fleet" && <>
            <Bar className="ml-auto size-10" />
            <Bar className="h-10 w-56 max-w-full" />
          </>}
        </div>
        {feature === "fleet" && (
          <div className={`${panel} divide-y divide-slate-500/25 overflow-hidden`}>
            <div className="hidden grid-cols-5 gap-6 bg-slate-50 p-4 md:grid">
              {[0, 1, 2, 3, 4].map(i => <Bar key={i} className="h-4 w-2/3 last:ml-auto" />)}
            </div>
            {[0, 1, 2, 3].map(i => (
              <div key={i} className="grid grid-cols-2 items-center gap-3 p-4 md:grid-cols-5 md:gap-6">
                <Bar className="h-4 w-3/5" />
                <div className="space-y-2 max-md:col-span-2"><Bar className="h-4 w-3/4" /><Bar className="h-3 w-1/2" /></div>
                <Bar className="h-4 w-2/3 max-md:col-span-2" />
                <Bar className="h-6 w-3/4 rounded-full" />
                <Bar className="ml-auto h-9 w-full" />
              </div>
            ))}
          </div>
        )}
        {feature === "routes" && (
          <div className="grid gap-4 md:grid-cols-3">
            {[0, 1, 2].map(i => (
              <div key={i} className={`${panel} space-y-3 p-4`}>
                <Bar className="h-5 w-3/5" /><Bar className="h-4 w-4/5" />
              </div>
            ))}
          </div>
        )}
        {feature === "drivers" && (
          <div className={`${panel} divide-y divide-slate-500/25 p-4`}>
            {[0, 1, 2, 3].map(i => (
              <div key={i} className="flex items-center justify-between py-3">
                <div className="w-2/3 space-y-2"><Bar className="h-3 w-1/2" /><Bar className="h-3 w-full" /></div>
                <Bar className="h-4 w-1/5 max-w-20" />
              </div>
            ))}
          </div>
        )}
        {feature === "reports" && (
          <div className={`${panel} flex flex-col items-center gap-4 p-6`}>
            <Bar className="h-4 w-full max-w-sm" /><Bar className="h-8 w-60 max-w-full" />
          </div>
        )}
      </div>
    </Loading>
  );
}
