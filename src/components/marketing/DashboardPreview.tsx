import { Icon } from "@/components/ui/Icon";

/**
 * Marketing preview of the dashboard shell.
 *
 * Deliberately labelled as an interface preview with illustrative values so it
 * is never mistaken for live system data. Live figures appear only inside the
 * authenticated dashboard, which reads from MySQL.
 */
export function DashboardPreview() {
  return (
    <div className="relative">
      <div
        className="pointer-events-none absolute -inset-6 rounded-[28px] bg-gradient-to-b from-cyan-100/40 to-transparent blur-2xl"
        aria-hidden="true"
      />

      <div className="relative overflow-hidden rounded-2xl border border-navy-200 bg-white shadow-[var(--shadow-float)]">
        {/* Window chrome */}
        <div className="flex items-center justify-between gap-3 border-b border-line bg-canvas px-4 py-2.5">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
            <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
            <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
          </div>
          <div className="flex items-center gap-2 rounded-md bg-white px-2 py-1 text-[10px] text-ink-500 ring-1 ring-inset ring-line">
            <Icon name="lock" size={9} />
            app.wave.local/dashboard
          </div>
          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-amber-700 ring-1 ring-inset ring-amber-200">
            Preview
          </span>
        </div>

        <div className="flex">
          {/* Sidebar */}
          <div className="hidden w-[124px] shrink-0 border-r border-line bg-white p-2.5 sm:block">
            <div className="mb-3 flex items-center gap-1.5 px-1">
              <span className="grid h-5 w-5 place-items-center rounded-[5px] bg-navy-900 text-cyan-300">
                <Icon name="wave" size={11} strokeWidth={2.2} />
              </span>
              <span className="text-[10px] font-semibold tracking-wide text-navy-900">WAVE</span>
            </div>
            <ul className="space-y-0.5">
              {[
                { icon: "grid" as const, label: "Overview", active: true },
                { icon: "users" as const, label: "Employees" },
                { icon: "activity" as const, label: "Monitoring" },
                { icon: "chart" as const, label: "Analytics" },
                { icon: "report" as const, label: "Reports" },
                { icon: "device" as const, label: "Devices" },
                { icon: "settings" as const, label: "Settings" },
              ].map((item) => (
                <li
                  key={item.label}
                  className={`flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[9.5px] font-medium ${
                    item.active ? "bg-navy-50 text-navy-900" : "text-ink-500"
                  }`}
                >
                  <Icon name={item.icon} size={10} />
                  {item.label}
                </li>
              ))}
            </ul>
          </div>

          {/* Content */}
          <div className="min-w-0 flex-1 bg-canvas p-3">
            <div className="mb-2.5 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-semibold text-navy-900">Overview</p>
                <p className="text-[8px] text-ink-500">Last 30 days</p>
              </div>
              <span className="flex items-center gap-1 rounded-md bg-white px-1.5 py-1 text-[8px] text-ink-500 ring-1 ring-inset ring-line">
                <Icon name="clock" size={8} />
                30 days
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { label: "Employees", icon: "users" as const },
                { label: "Present now", icon: "eye" as const },
                { label: "Activities", icon: "activity" as const },
                { label: "Cameras", icon: "camera" as const },
              ].map((card) => (
                <div key={card.label} className="rounded-lg bg-white p-2 ring-1 ring-inset ring-line">
                  <div className="flex items-center justify-between">
                    <span className="text-[7.5px] text-ink-500">{card.label}</span>
                    <Icon name={card.icon} size={8} className="text-slate-300" />
                  </div>
                  <div className="mt-1.5 h-2.5 w-8 rounded-sm bg-slate-200" />
                </div>
              ))}
            </div>

            <div className="mt-2 rounded-lg bg-white p-2.5 ring-1 ring-inset ring-line">
              <div className="flex items-center justify-between">
                <span className="text-[8px] font-medium text-ink-700">Daily activity</span>
                <div className="flex gap-1">
                  <span className="h-1 w-1 rounded-full bg-cyan-500" />
                  <span className="h-1 w-1 rounded-full bg-slate-200" />
                </div>
              </div>
              <svg viewBox="0 0 240 62" className="mt-1.5 h-[62px] w-full" aria-hidden="true">
                <defs>
                  <linearGradient id="previewArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0891b2" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#0891b2" stopOpacity="0.01" />
                  </linearGradient>
                </defs>
                {[12, 28, 44].map((y) => (
                  <line key={y} x1="0" x2="240" y1={y} y2={y} stroke="#eef2f7" />
                ))}
                <path
                  d="M0 48 L24 42 L48 45 L72 30 L96 34 L120 20 L144 26 L168 14 L192 22 L216 11 L240 17 L240 62 L0 62 Z"
                  fill="url(#previewArea)"
                />
                <path
                  d="M0 48 L24 42 L48 45 L72 30 L96 34 L120 20 L144 26 L168 14 L192 22 L216 11 L240 17"
                  fill="none"
                  stroke="#0891b2"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
              </svg>
            </div>

            <div className="mt-2 rounded-lg bg-white p-2 ring-1 ring-inset ring-line">
              <span className="text-[8px] font-medium text-ink-700">Recent events</span>
              <ul className="mt-1.5 space-y-1.5">
                {[
                  { dot: "bg-emerald-500", w: "w-full" },
                  { dot: "bg-amber-500", w: "w-4/5" },
                  { dot: "bg-slate-400", w: "w-3/5" },
                ].map((row, i) => (
                  <li key={i} className="flex items-center gap-1.5">
                    <span className={`h-1 w-1 shrink-0 rounded-full ${row.dot}`} />
                    <span className={`h-1.5 rounded-sm bg-slate-100 ${row.w}`} />
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>

      <p className="mt-3 text-center text-[11px] text-ink-500">
        Interface preview with illustrative values — the live dashboard shows your database records.
      </p>
    </div>
  );
}