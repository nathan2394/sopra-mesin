import { useCallback, useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from "@headlessui/react";
import { ArrowLeft, ArrowUpRight, RefreshCw, X } from "lucide-react";
import { api } from "../../api/client";
import type { CockpitRange, DashboardLevel2Response, TimelineStatus } from "../../dashboard/types";
import { formatNumber, t, useLanguage } from "../../i18n";
import * as ui from "../../ui/classNames";

const TIMELINE_COLORS: Record<TimelineStatus, string> = {
  RUNNING: "bg-emerald-500",
  ALARM: "bg-rose-500",
  IDLE: "bg-amber-400",
  CHANGEOVER: "bg-sky-500",
  OFFLINE: "bg-slate-400",
};

const fmtInt = (val: number | null | undefined) =>
  val === null || val === undefined || Number.isNaN(val) ? "—" : formatNumber(Math.round(val));

export function MachineCockpitPage() {
  useLanguage();
  const { machineId = "1" } = useParams();
  const [searchParams] = useSearchParams();
  const reqDate = searchParams.get("date") ?? "";
  const reqShift = searchParams.get("shift") ?? "";

  const [range, setRange] = useState<CockpitRange>("shift");
  const [data, setData] = useState<DashboardLevel2Response | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [oeeModalOpen, setOeeModalOpen] = useState(false);
  const [dtModalOpen, setDtModalOpen] = useState(false);

  const loadData = useCallback(async (forceRefresh = false) => {
    setIsLoading(true);
    try {
      const qs = new URLSearchParams({ range });
      if (reqDate) qs.set("date", reqDate);
      if (reqShift && reqShift !== "ALL") qs.set("shift", reqShift);
      if (forceRefresh) qs.set("refresh", "true");
      const payload = await api<DashboardLevel2Response>(`/dashboard/machines/${machineId}?${qs.toString()}`);
      setData(payload);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("Gagal memuat data Level 2."));
    } finally {
      setIsLoading(false);
    }
  }, [machineId, range, reqDate, reqShift]);

  useEffect(() => {
    void loadData(false);
    const timer = window.setInterval(() => {
      void loadData(false);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [loadData]);

  const m = data?.meta;
  const k = data?.kpi;
  const h = data?.health;

  const statusBadgeClass = m?.status === "RUNNING"
    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
    : m?.status === "STOPPED"
      ? "border-rose-200 bg-rose-50 text-rose-700"
      : m?.status === "MAINT"
        ? "border-sky-200 bg-sky-50 text-sky-700"
        : "border-slate-200 bg-slate-100 text-slate-600";

  const achWidth = k?.achievementPct !== null && k?.achievementPct !== undefined
    ? Math.min(100, k.achievementPct)
    : 0;
  const achBarColor = achWidth >= 90 ? "bg-emerald-500" : achWidth >= 75 ? "bg-amber-400" : "bg-rose-500";

  const totalTimelineMin = Math.max(
    1,
    (data?.timeline.segments ?? []).reduce((acc, seg) => acc + seg.minutes, 0),
  );

  const healthScoreColor = h?.score === null || h?.score === undefined
    ? "text-slate-400"
    : h.score >= 85
      ? "text-emerald-600"
      : h.score >= 70
        ? "text-amber-600"
        : "text-rose-600";

  const healthRows = h ? [
    {
      label: "Oil Temperature",
      val: h.oilTemp ? `${h.oilTemp.actual} °C / ${h.oilTemp.setpoint} °C` : "—",
      ok: !h.oilTemp || h.oilTemp.actual - h.oilTemp.setpoint <= 3,
    },
    {
      label: "Barrel Temperature",
      val: h.barrelTemp ? `${h.barrelTemp.actual} °C / ${h.barrelTemp.setpoint} °C` : "—",
      ok: !h.barrelTemp || h.barrelTemp.dev <= 3,
    },
    {
      label: "HR Temperature",
      val: h.hrTemp ? `${h.hrTemp.actual} °C / ${h.hrTemp.setpoint} °C` : "—",
      ok: !h.hrTemp || h.hrTemp.dev <= 3,
    },
    {
      label: "Cavity Flow",
      val: h.cavityFlow ? `${h.cavityFlow.actual}${h.cavityFlow.setpoint ? ` / ${h.cavityFlow.setpoint}` : ""} L/min` : "—",
      ok: true,
    },
    {
      label: "Core Flow",
      val: h.coreFlow ? `${h.coreFlow.actual}${h.coreFlow.setpoint ? ` / ${h.coreFlow.setpoint}` : ""} L/min` : "—",
      ok: true,
    },
    {
      label: "Cycle Stability",
      val: h.cycleStabilitySec !== null ? `±${h.cycleStabilitySec} sec` : "—",
      ok: h.cycleStabilitySec === null || h.cycleStabilitySec <= 0.3,
    },
    {
      label: "Live Power",
      val: h.livePowerKw !== null && h.livePowerKw !== undefined ? `${h.livePowerKw} kW` : "No Meter",
      ok: true,
    },
    {
      label: "Energy / 1,000 pcs",
      val: h.energyPer1kPcs !== null
        ? `${h.energyPer1kPcs} kWh`
        : (h.energyKwh !== null ? `${h.energyKwh} kWh (total)` : "No Meter"),
      ok: true,
    },
  ] : [];

  return (
    <div className={`${ui.page} space-y-4`}>
      <header className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-base font-bold tracking-wide text-slate-900 uppercase">
              {t("Machine Cockpit")}
            </h1>
            <span className="rounded-md border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
              {m?.code ?? t("Loading...")}
            </span>
            <span className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${statusBadgeClass}`}>
              {m?.status ?? "—"}
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <select
              aria-label={t("Time range")}
              value={range}
              onChange={(e) => setRange(e.target.value as CockpitRange)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-brand-500 focus:outline-none"
            >
              <option value="shift">{t("Current Shift")}</option>
              <option value="24h">{t("Last 24 Hours")}</option>
            </select>
            <button
              type="button"
              onClick={() => void loadData(true)}
              disabled={isLoading}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw size={14} className={isLoading ? "animate-spin text-brand-600" : ""} />
              <span>{t("Refresh")}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/" className="inline-flex items-center gap-1.5 font-medium text-brand-600 no-underline hover:text-brand-700">
              <ArrowLeft size={14} />
              <span>{t("Back to Factory")}</span>
            </Link>
            <span className="text-sm font-bold text-slate-900">{m?.code ?? "—"}</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-slate-500">
            <span>{t("Product")}: <strong className="text-slate-900">{m?.product ?? "—"}</strong></span>
            <span>MO: <strong className="text-slate-900">{m?.moNumber ?? "—"}</strong></span>
            <span>Operator: <strong className="text-slate-700">{m?.operator ?? "—"}</strong></span>
            <span>{t("Running Since")}: <strong className="text-emerald-600">{m?.runningSince ?? "—"}</strong></span>
            <span>Sync: <strong className="text-brand-600">{m?.lastSync ?? "—"}</strong></span>
          </div>
        </div>
      </header>

      {error && (
        <div role="alert" className={ui.bannerError}>
          {error}
        </div>
      )}

      {data && k && (
        <>
          <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <div className="flex min-h-[116px] flex-col justify-between rounded-xl border border-slate-200 bg-white p-4">
              <span className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">{t("OUTPUT")}</span>
              <div className="mt-2 tabular-nums">
                <span className="text-2xl font-bold text-slate-900">{fmtInt(k.outputPcs)}</span>
                <span className="ml-1 text-xs text-slate-500">pcs</span>
              </div>
              <div className="mt-2 text-xs text-slate-500 tabular-nums">
                {t("of")} {fmtInt(k.targetQty)} pcs
              </div>
            </div>

            <div className="flex min-h-[116px] flex-col justify-between rounded-xl border border-slate-200 bg-white p-4">
              <span className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">{t("ACHIEVEMENT")}</span>
              <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                {k.achievementPct !== null ? `${k.achievementPct.toFixed(1)}%` : "—"}
              </div>
              <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div className={`h-full rounded-full transition-all duration-300 ${achBarColor}`} style={{ width: `${achWidth}%` }} />
              </div>
            </div>

            <div className="flex min-h-[116px] flex-col justify-between rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">{t("CYCLE TIME")}</span>
                {k.ctDevPct !== null && (
                  <span className={`text-xs font-semibold tabular-nums ${k.ctDevPct > 5 ? "text-amber-600" : "text-emerald-600"}`}>
                    {k.ctDevPct > 0 ? "+" : ""}{k.ctDevPct}%
                  </span>
                )}
              </div>
              <div className="mt-2 tabular-nums">
                <span className="text-2xl font-bold text-slate-900">
                  {k.cycleTimeSec !== null ? k.cycleTimeSec.toFixed(2) : "—"}
                </span>
                <span className="ml-1 text-xs text-slate-500">sec</span>
              </div>
              <div className="mt-2 text-xs text-slate-500 tabular-nums">
                Target {k.targetCycleTimeSec !== null ? k.targetCycleTimeSec.toFixed(2) : "—"} sec
              </div>
            </div>

            <button
              type="button"
              onClick={() => setOeeModalOpen(true)}
              className="group flex min-h-[116px] cursor-pointer flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-brand-400"
            >
              <div className="flex w-full items-center justify-between">
                <span className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">OEE</span>
                <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-brand-600 group-hover:underline">
                  Breakdown <ArrowUpRight size={11} />
                </span>
              </div>
              <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                {k.oeePct !== null ? `${k.oeePct.toFixed(1)}%` : "—"}
              </div>
              <div className="mt-2 flex h-6 items-end gap-0.5">
                {(k.oeeSparkline ?? []).map((v, idx) => (
                  <div
                    key={idx}
                    className={`flex-1 rounded-t-xs ${v >= 80 ? "bg-emerald-500" : v >= 50 ? "bg-amber-400" : "bg-rose-500"}`}
                    style={{ height: `${Math.max(12, v)}%` }}
                    title={`${v}%`}
                  />
                ))}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setDtModalOpen(true)}
              className="group flex min-h-[116px] cursor-pointer flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-amber-400"
            >
              <div className="flex w-full items-center justify-between">
                <span className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">{t("DOWNTIME")}</span>
                <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-600 group-hover:underline">
                  {t("Details")} <ArrowUpRight size={11} />
                </span>
              </div>
              <div className="mt-2 tabular-nums">
                <span className="text-2xl font-bold text-slate-900">{fmtInt(k.downtimeMin)}</span>
                <span className="ml-1 text-xs text-slate-500">min</span>
              </div>
              <div className="mt-2 text-xs text-slate-500 tabular-nums">{k.downtimeEvents} events</div>
            </button>

            <div className="flex min-h-[116px] flex-col justify-between rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">{t("REJECT RATE")}</span>
                <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
                  Pending QC
                </span>
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-400 tabular-nums">—</div>
              <div className="mt-2 text-xs text-slate-400">{t("Waiting QC judgement")}</div>
            </div>
          </section>

          <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
              <div>
                <h2 className="text-xs font-bold tracking-wider text-slate-700 uppercase">{t("MACHINE TIMELINE")}</h2>
                <div className="mt-6 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                  <span>{data.timeline.startLabel}</span>
                  <span>{data.timeline.midLabel}</span>
                  <span className="font-semibold text-brand-600">{data.timeline.endLabel}</span>
                </div>
                <div className="mt-2 flex h-12 w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                  {data.timeline.segments.map((seg, idx) => (
                    <div
                      key={`${seg.startMs}-${idx}`}
                      className={`${TIMELINE_COLORS[seg.status] ?? "bg-slate-400"} h-full border-r border-white/40 last:border-r-0`}
                      style={{ width: `${(seg.minutes / totalTimelineMin) * 100}%` }}
                      title={`${seg.status} (${seg.startLabel}–${seg.endLabel} • ${seg.minutes} min)`}
                    />
                  ))}
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-xs bg-emerald-500" /> Running</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-xs bg-rose-500" /> Alarm</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-xs bg-amber-400" /> Idle</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-xs bg-sky-500" /> Changeover</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-xs bg-slate-400" /> Offline</span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-xs font-bold tracking-wider text-slate-700 uppercase">{t("MACHINE HEALTH")}</h2>
                <div className="text-sm font-bold text-slate-700 tabular-nums">
                  Score: <span className={healthScoreColor}>{h?.score !== null && h?.score !== undefined ? `${h.score} / 100` : "—"}</span>
                </div>
              </div>
              <div className="mt-3 space-y-2.5 text-xs tabular-nums">
                {healthRows.map((row) => (
                  <div key={row.label} className="flex items-center justify-between border-b border-slate-100 py-1 last:border-0">
                    <span className="flex items-center gap-2 text-slate-600">
                      <span className={`h-2 w-2 rounded-full ${row.val === "—" || row.val === "No Meter" ? "bg-slate-300" : row.ok ? "bg-emerald-500" : "bg-amber-500"}`} />
                      {t(row.label)}
                    </span>
                    <span className={`font-semibold ${row.val === "No Meter" ? "text-slate-400" : "text-slate-900"}`}>
                      {row.val}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="border-b border-slate-100 pb-3 text-xs font-bold tracking-wider text-slate-700 uppercase">
                {t("ACTIVE EVENTS")}
              </h2>
              <div className="mt-3 max-h-[280px] space-y-3 overflow-y-auto pr-1 text-xs">
                {data.activeEvents.length === 0 ? (
                  <div className="py-10 text-center text-slate-400">
                    {t("No abnormal alarms or events in this period.")}
                  </div>
                ) : (
                  data.activeEvents.map((ev, idx) => {
                    const icon = ev.type === "ALARM" ? "⚠" : ev.type === "RESOLVED" ? "✓" : "ℹ";
                    const col = ev.type === "ALARM" ? "text-amber-600" : ev.type === "RESOLVED" ? "text-emerald-600" : "text-brand-600";
                    return (
                      <div key={`${ev.title}-${ev.startedAt}-${idx}`} className="flex items-start gap-2.5 border-b border-slate-100 pb-2.5 last:border-0">
                        <span className={`${col} mt-0.5 text-sm leading-none`}>{icon}</span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-slate-900" title={ev.title}>{ev.title}</p>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {t("Time")}: {ev.startedAt} • <span className={col}>{ev.status}</span>
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </section>
        </>
      )}

      <Dialog open={oeeModalOpen} onClose={() => setOeeModalOpen(false)} className="relative z-50">
        <DialogBackdrop className="fixed inset-0 bg-slate-950/30" />
        <div className="fixed inset-0 overflow-y-auto p-4 sm:p-6">
          <div className="flex min-h-full items-center justify-center">
            <DialogPanel className="w-full max-w-lg space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <DialogTitle className="text-sm font-bold tracking-wider text-slate-900 uppercase">
                    OEE Breakdown (A × P × Q)
                  </DialogTitle>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {t("Machine effectiveness components for the selected period")}
                  </p>
                </div>
                <button type="button" aria-label={t("Close")} onClick={() => setOeeModalOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                  <X size={18} />
                </button>
              </div>
              {data && (
                <div className="space-y-4 text-xs tabular-nums">
                  <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <span className="text-slate-600">OEE = Availability × Performance × Quality</span>
                    <span className="text-lg font-bold text-emerald-600">
                      {data.oeeBreakdown.oeePct !== null ? `${data.oeeBreakdown.oeePct}%` : "—"}
                    </span>
                  </div>
                  {[
                    {
                      name: "Availability",
                      pct: data.oeeBreakdown.availabilityPct,
                      color: "bg-emerald-500",
                      detail: `Run ${data.oeeBreakdown.runMinutes} min / Planned ${data.oeeBreakdown.plannedMinutes} min (Downtime ${data.oeeBreakdown.downtimeMin} min)`,
                    },
                    {
                      name: "Performance",
                      pct: data.oeeBreakdown.performancePct,
                      color: "bg-sky-500",
                      detail: `Actual CT ${data.oeeBreakdown.actualCt ?? "—"}s vs Target ${data.oeeBreakdown.targetCt ?? "—"}s (${fmtInt(data.oeeBreakdown.shots)} shots × ${data.oeeBreakdown.cavity} cav)`,
                    },
                    {
                      name: "Quality (Est.)",
                      pct: data.oeeBreakdown.qualityPct,
                      color: "bg-amber-400",
                      detail: t("Pending QC — updates automatically when QC reject data is connected"),
                    },
                  ].map((item) => (
                    <div key={item.name} className="space-y-1.5">
                      <div className="flex justify-between font-semibold">
                        <span className="text-slate-800">{item.name}</span>
                        <span className="text-slate-900">{item.pct.toFixed(1)}%</span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div className={`${item.color} h-full rounded-full`} style={{ width: `${Math.min(100, item.pct)}%` }} />
                      </div>
                      <p className="text-[11px] text-slate-500">{item.detail}</p>
                    </div>
                  ))}
                </div>
              )}
            </DialogPanel>
          </div>
        </div>
      </Dialog>

      <Dialog open={dtModalOpen} onClose={() => setDtModalOpen(false)} className="relative z-50">
        <DialogBackdrop className="fixed inset-0 bg-slate-950/30" />
        <div className="fixed inset-0 overflow-y-auto p-4 sm:p-6">
          <div className="flex min-h-full items-center justify-center">
            <DialogPanel className="w-full max-w-lg space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <DialogTitle className="text-sm font-bold tracking-wider text-slate-900 uppercase">
                    {t("Downtime Breakdown")}
                  </DialogTitle>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {t("Stop duration classification from PLC signals and schedules")}
                  </p>
                </div>
                <button type="button" aria-label={t("Close")} onClick={() => setDtModalOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                  <X size={18} />
                </button>
              </div>
              {data && (
                <div className="space-y-3 text-xs tabular-nums">
                  {data.downtimeBreakdown.length === 0 ? (
                    <p className="py-6 text-center text-slate-400">
                      {t("No downtime recorded in this period.")}
                    </p>
                  ) : (
                    data.downtimeBreakdown.map((c) => (
                      <div key={c.key} className="space-y-1.5">
                        <div className="flex justify-between">
                          <span className="font-semibold text-slate-800">{c.label}</span>
                          <span className="font-semibold text-slate-900">
                            {c.minutes} min <span className="font-normal text-slate-500">({c.events}x • {c.pct}%)</span>
                          </span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full" style={{ width: `${c.pct}%`, backgroundColor: c.color }} />
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </DialogPanel>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
