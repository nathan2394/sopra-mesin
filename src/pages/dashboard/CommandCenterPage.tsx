import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  Info,
  Maximize2,
  Minimize2,
  PowerOff,
  RefreshCw,
  Search,
  WifiOff,
  Zap,
} from "lucide-react";
import { api } from "../../api/client";
import { PageHeader } from "../../components/PageHeader";
import { evaluateDashboard, isAttentionCard } from "../../dashboard/evaluate";
import type {
  DashboardLevel1Response,
  EvaluatedMachineCard,
  EvaluatedSummary,
  MonitorTheme,
  ShiftFilter,
  StatusFilter,
} from "../../dashboard/types";
import { formatNumber, t, useLanguage } from "../../i18n";
import * as ui from "../../ui/classNames";

export interface CommandCenterPageProps {
  mode?: "app" | "monitor";
  theme?: MonitorTheme;
  lockedPlant?: string;
  displayTitle?: string;
  externalData?: DashboardLevel1Response | null;
  externalLoading?: boolean;
  externalError?: string | null;
  onToggleFullscreen?: () => void;
  isFullscreen?: boolean;
}

const STATUS_PILLS: ReadonlyArray<{ value: StatusFilter; label: string }> = [
  { value: "ALL", label: "All" },
  { value: "RUNNING", label: "Running" },
  { value: "ATTENTION", label: "Attention" },
  { value: "STOPPED", label: "Stopped" },
  { value: "IDLE", label: "Idle / Maint" },
  { value: "OFFLINE", label: "Offline" },
  { value: "NO_IOT", label: "No IoT" },
  { value: "INACTIVE", label: "Inactive" },
];

const fmtInt = (val: number | null | undefined) =>
  val === null || val === undefined || Number.isNaN(val) ? "—" : formatNumber(Math.round(val));

function currentWibClock(): string {
  const now = new Date(Date.now() + 7 * 3_600_000);
  const hh = String(now.getUTCHours()).padStart(2, "0");
  const mm = String(now.getUTCMinutes()).padStart(2, "0");
  const ss = String(now.getUTCSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss} WIB`;
}

function formatDelta(
  current: number | null | undefined,
  prev: number | null | undefined,
  unit: string,
  higherIsBetter: boolean,
  dark: boolean,
) {
  if (current === null || prev === null || current === undefined || prev === undefined) {
    return <span className={dark ? "text-slate-500" : "text-slate-400"}>{t("No prev day data")}</span>;
  }
  const diff = current - prev;
  const absStr = unit === "%" ? Math.abs(diff).toFixed(1) : String(Math.round(Math.abs(diff)));
  if (Math.abs(diff) < 0.05) {
    return <span className={dark ? "text-slate-400" : "text-slate-500"}>• 0{unit} {t("vs yesterday")}</span>;
  }
  const isUp = diff > 0;
  const isGood = higherIsBetter ? isUp : !isUp;
  const color = isGood
    ? (dark ? "text-emerald-400" : "text-emerald-600")
    : (dark ? "text-rose-400" : "text-rose-600");
  const arrow = isUp ? "▲ +" : "▼ -";
  return <span className={`${color} font-medium`}>{arrow}{absStr}{unit} {t("vs yesterday")}</span>;
}

function getHealthColor(score: number | null | undefined, dark: boolean) {
  if (score === null || score === undefined) return dark ? "text-slate-500" : "text-slate-400";
  if (score >= 85) return dark ? "text-emerald-400" : "text-emerald-600";
  if (score >= 70) return dark ? "text-amber-400" : "text-amber-600";
  return dark ? "text-rose-400" : "text-rose-600";
}

function getAchColor(pct: number | null | undefined, dark: boolean) {
  if (pct === null || pct === undefined) return dark ? "text-slate-400" : "text-slate-400";
  if (pct >= 90) return dark ? "text-emerald-400" : "text-emerald-600";
  if (pct >= 75) return dark ? "text-amber-300" : "text-amber-600";
  return dark ? "text-rose-400" : "text-rose-600";
}

function getCardStyle(m: EvaluatedMachineCard, dark: boolean) {
  if (dark) {
    if (m.status === "INACTIVE") {
      return {
        border: "border-dashed border-slate-700/80 bg-slate-950/60 opacity-75",
        badge: "bg-slate-800/90 text-slate-300 border border-slate-700",
        badgeLabel: "INACTIVE",
        dot: "border border-slate-500 bg-transparent",
      };
    }
    if (m.status === "NO_IOT") {
      return {
        border: "border-indigo-900/50 bg-[#0f172a]/90 opacity-85",
        badge: "bg-indigo-500/15 text-indigo-300 border border-indigo-500/30",
        badgeLabel: "NO IOT",
        dot: "bg-indigo-400/70",
      };
    }
    if (m.status === "OFFLINE") {
      return {
        border: "border-slate-700/70 bg-slate-900/50 opacity-75",
        badge: "bg-slate-700/80 text-slate-300 border border-slate-600",
        badgeLabel: "OFFLINE",
        dot: "bg-slate-400",
      };
    }
    if (m.status === "STOPPED") {
      return {
        border: "border-rose-500/50 bg-gradient-to-b from-rose-950/35 to-[#111927]",
        badge: "bg-rose-500/20 text-rose-400 border border-rose-500/40",
        badgeLabel: "STOPPED",
        dot: "bg-rose-500 animate-pulse",
      };
    }
    if (m.isMaintenance) {
      return {
        border: "border-sky-500/40 bg-gradient-to-b from-sky-950/25 to-[#111927]",
        badge: "bg-sky-500/20 text-sky-300 border border-sky-500/40",
        badgeLabel: "MAINT",
        dot: "bg-sky-400",
      };
    }
    if (m.status === "IDLE") {
      return {
        border: "border-amber-500/40 bg-[#111927]",
        badge: "bg-amber-500/20 text-amber-300 border border-amber-500/40",
        badgeLabel: "IDLE",
        dot: "bg-amber-400",
      };
    }
    if (isAttentionCard(m)) {
      return {
        border: "border-amber-500/40 bg-gradient-to-b from-amber-950/20 to-[#111927]",
        badge: "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40",
        badgeLabel: "RUNNING",
        dot: "bg-amber-400",
      };
    }
    return {
      border: "border-slate-800 hover:border-emerald-500/40 bg-[#111927]",
      badge: "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40",
      badgeLabel: "RUNNING",
      dot: "bg-emerald-400",
    };
  }

  if (m.status === "INACTIVE") {
    return {
      border: "border-dashed border-slate-300 bg-slate-50/90 opacity-70 hover:opacity-90",
      badge: "bg-slate-100 text-slate-600 border border-slate-200",
      badgeLabel: "INACTIVE",
      dot: "border border-slate-400 bg-transparent",
    };
  }
  if (m.status === "NO_IOT") {
    return {
      border: "border-indigo-200 bg-indigo-50/30 hover:border-indigo-300",
      badge: "bg-indigo-50 text-indigo-700 border border-indigo-200",
      badgeLabel: "NO IOT",
      dot: "bg-indigo-500",
    };
  }
  if (m.status === "OFFLINE") {
    return {
      border: "border-slate-300 bg-slate-50/70 opacity-85",
      badge: "bg-slate-100 text-slate-700 border border-slate-200",
      badgeLabel: "OFFLINE",
      dot: "bg-slate-400",
    };
  }
  if (m.status === "STOPPED") {
    return {
      border: "border-rose-300 bg-gradient-to-b from-rose-50/80 to-white",
      badge: "bg-rose-50 text-rose-700 border border-rose-200",
      badgeLabel: "STOPPED",
      dot: "bg-rose-500 animate-pulse",
    };
  }
  if (m.isMaintenance) {
    return {
      border: "border-sky-300 bg-gradient-to-b from-sky-50/70 to-white",
      badge: "bg-sky-50 text-sky-700 border border-sky-200",
      badgeLabel: "MAINT",
      dot: "bg-sky-500",
    };
  }
  if (m.status === "IDLE") {
    return {
      border: "border-amber-300 bg-white",
      badge: "bg-amber-50 text-amber-700 border border-amber-200",
      badgeLabel: "IDLE",
      dot: "bg-amber-500",
    };
  }
  if (isAttentionCard(m)) {
    return {
      border: "border-amber-300 bg-gradient-to-b from-amber-50/60 to-white",
      badge: "bg-emerald-50 text-emerald-700 border border-emerald-200",
      badgeLabel: "RUNNING",
      dot: "bg-amber-500",
    };
  }
  return {
    border: "border-slate-200 bg-white hover:border-emerald-300",
    badge: "bg-emerald-50 text-emerald-700 border border-emerald-200",
    badgeLabel: "RUNNING",
    dot: "bg-emerald-500",
  };
}

export function CommandCenterPage({
  mode = "app",
  theme = "light",
  lockedPlant = "ALL",
  displayTitle,
  externalData = null,
  externalLoading = false,
  externalError = null,
  onToggleFullscreen,
  isFullscreen = false,
}: CommandCenterPageProps) {
  useLanguage();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialDateParam = searchParams.get("date") ?? "";
  const isMonitor = mode === "monitor";
  const dark = isMonitor && theme === "dark";

  const [fetchedDb, setFetchedDb] = useState<DashboardLevel1Response | null>(null);
  const [date, setDate] = useState("");
  const [plant, setPlant] = useState(lockedPlant);
  const [shift, setShift] = useState<ShiftFilter>("1");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [search, setSearch] = useState("");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [fetching, setFetching] = useState(!isMonitor);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [wibClock, setWibClock] = useState(currentWibClock);
  const [pageIdx, setPageIdx] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const gridWrapRef = useRef<HTMLDivElement>(null);
  const firstLoadRef = useRef(true);

  const db = isMonitor ? externalData : fetchedDb;
  const isLoading = isMonitor ? externalLoading : fetching;
  const error = isMonitor ? externalError : fetchError;

  const loadData = useCallback(async (forceRefresh = false) => {
    if (isMonitor) return;
    setFetching(true);
    try {
      const qs = new URLSearchParams();
      if (initialDateParam) qs.set("date", initialDateParam);
      if (forceRefresh) qs.set("refresh", "true");
      const query = qs.toString();
      const payload = await api<DashboardLevel1Response>(`/dashboard/machines${query ? `?${query}` : ""}`);
      setFetchedDb(payload);
      setFetchError(null);

      setDate((prev) =>
        prev === payload.meta.todayDate || prev === payload.meta.yesterdayDate
          ? prev
          : payload.meta.todayDate,
      );
      if (firstLoadRef.current && payload.meta.currentShift) {
        const cur = payload.meta.currentShift;
        if (cur === "1" || cur === "2" || cur === "3") {
          setShift(cur);
        }
        firstLoadRef.current = false;
      }
    } catch (cause) {
      setFetchError(cause instanceof Error ? cause.message : t("Gagal mengambil data dashboard."));
    } finally {
      setFetching(false);
    }
  }, [initialDateParam, isMonitor]);

  useEffect(() => {
    if (isMonitor) return;
    void loadData(false);
  }, [isMonitor, loadData]);

  useEffect(() => {
    if (isMonitor || !autoRefresh) return;
    const timer = window.setInterval(() => {
      void loadData(false);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [autoRefresh, isMonitor, loadData]);

  useEffect(() => {
    if (!isMonitor) return;
    const timer = window.setInterval(() => setWibClock(currentWibClock()), 1000);
    return () => window.clearInterval(timer);
  }, [isMonitor]);

  useEffect(() => {
    if (!isMonitor) return;
    const el = gridWrapRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w <= 0 || h <= 0) return;
      const cols = w >= 1280 ? 5 : w >= 1024 ? 3 : w >= 640 ? 2 : 1;
      const rows = Math.max(1, Math.floor((h + 12) / 222));
      setPageSize(cols * rows);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [isMonitor, db]);

  const effectiveDate = isMonitor ? (db?.meta.todayDate ?? "") : date;
  const effectivePlant = isMonitor ? lockedPlant : plant;
  const effectiveShift: ShiftFilter = isMonitor
    ? ((db?.meta.currentShift === "1" || db?.meta.currentShift === "2" || db?.meta.currentShift === "3")
      ? db.meta.currentShift
      : "1")
    : shift;

  const plants = useMemo(
    () => [...new Set((db?.machines ?? []).map((m) => m.plant).filter(Boolean))].sort(),
    [db],
  );

  useEffect(() => {
    if (!isMonitor && plant !== "ALL" && plants.length > 0 && !plants.includes(plant)) {
      setPlant("ALL");
    }
  }, [isMonitor, plant, plants]);

  const evaluated = useMemo(() => {
    if (!db || !effectiveDate) return null;
    const current = evaluateDashboard(db, effectiveDate, effectivePlant, effectiveShift);
    const prev = effectiveDate === db.meta.todayDate
      ? evaluateDashboard(db, db.meta.yesterdayDate, effectivePlant, effectiveShift)
      : null;
    return { current, prev };
  }, [db, effectiveDate, effectivePlant, effectiveShift]);

  const filteredCards = useMemo(() => {
    if (!evaluated) return [];
    if (isMonitor) return evaluated.current.cards;
    const q = search.trim().toLowerCase();
    return evaluated.current.cards.filter((m) => {
      if (statusFilter === "ATTENTION") {
        if (!isAttentionCard(m)) return false;
      } else if (statusFilter !== "ALL" && m.status !== statusFilter) {
        return false;
      }
      if (q) {
        const hay = `${m.code} ${m.brand} ${m.product ?? ""} ${m.nextWo ?? ""} ${m.status}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [evaluated, isMonitor, search, statusFilter]);

  const totalPages = isMonitor ? Math.max(1, Math.ceil(filteredCards.length / pageSize)) : 1;
  const safePageIdx = pageIdx >= totalPages ? 0 : pageIdx;
  const visibleCards = isMonitor
    ? filteredCards.slice(safePageIdx * pageSize, (safePageIdx + 1) * pageSize)
    : filteredCards;

  useEffect(() => {
    if (pageIdx >= totalPages) setPageIdx(0);
  }, [pageIdx, totalPages]);

  useEffect(() => {
    if (!isMonitor || totalPages <= 1) return;
    const timer = window.setInterval(() => {
      setPageIdx((prev) => (prev + 1) % totalPages);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [isMonitor, totalPages]);

  const s: EvaluatedSummary | null = evaluated?.current.summary ?? null;
  const ps: EvaluatedSummary | null = evaluated?.prev?.summary ?? null;

  const syncBadge = (() => {
    if (error && !db) {
      return (
        <span className={`inline-flex items-center gap-1.5 ${dark ? "text-rose-400" : "text-rose-600"}`}>
          <span className="h-2 w-2 rounded-full bg-rose-500" />
          {t("Connection failed")}
        </span>
      );
    }
    if (!db || !s) {
      return (
        <span className={`inline-flex items-center gap-1.5 ${dark ? "text-slate-400" : "text-slate-500"}`}>
          <span className="h-2 w-2 rounded-full bg-slate-400" />
          {t("Loading dashboard...")}
        </span>
      );
    }
    if (s.totalActiveMachines === 0) {
      return (
        <span className={`inline-flex items-center gap-1.5 ${dark ? "text-indigo-300" : "text-indigo-600"}`}>
          <span className={`h-2 w-2 rounded-full ${dark ? "bg-indigo-400" : "bg-indigo-500"}`} />
          {t("No IoT sensors in this filter")} • Shift {db.meta.currentShift}
        </span>
      );
    }
    if (s.isSyncStale) {
      return (
        <span className={`inline-flex items-center gap-1.5 ${dark ? "text-amber-400" : "text-amber-600"}`}>
          <span className={`h-2 w-2 rounded-full animate-pulse ${dark ? "bg-amber-400" : "bg-amber-500"}`} />
          Sync Stale ({s.lastSyncAt})
        </span>
      );
    }
    return (
      <span className={`inline-flex items-center gap-1.5 ${dark ? "text-emerald-400" : "text-emerald-600"}`}>
        <span className={`h-2 w-2 rounded-full ${dark ? "bg-emerald-400" : "bg-emerald-500"}`} />
        Last IoT Sync: {s.lastSyncAt} • Shift {db.meta.currentShift}
      </span>
    );
  })();

  const runningNotes: string[] = [];
  if (s && s.noIotCount > 0) runningNotes.push(`${s.noIotCount} No IoT`);
  if (s && s.inactiveCount > 0) runningNotes.push(`${s.inactiveCount} Off`);

  const kpiPaceRef = s
    ? (s.isOngoingView && s.paceAchievementPct !== null ? s.paceAchievementPct : s.achievementPct)
    : null;
  const kpiOutTooltip = s
    ? (s.isOngoingView && s.outputElapsedTarget > 0
      ? `${t("Target until now")}: ${fmtInt(s.outputElapsedTarget)} pcs (${s.paceAchievementPct !== null ? s.paceAchievementPct.toFixed(1) + "% pace" : "—"})`
      : `${t("Shift target")}: ${fmtInt(s.outputTarget)} pcs`)
    : "";

  const kpiCards = s ? [
    {
      label: "OEE",
      value: s.oeePct !== null ? `${s.oeePct.toFixed(1)}%` : "—",
      unit: "",
      badge: s.isQualityEstimated ? "Est." : "",
      valueClass: dark ? "text-white" : "text-slate-900",
      subLeft: formatDelta(s.oeePct, ps?.oeePct, "%", true, dark),
      subRight: null,
    },
    {
      label: "Output",
      value: s.totalActiveMachines > 0 ? fmtInt(s.outputActual) : "—",
      unit: s.totalActiveMachines > 0 ? "pcs" : "",
      badge: "",
      valueClass: dark ? "text-white" : "text-slate-900",
      subLeft: <span title={kpiOutTooltip}>Target {fmtInt(s.outputTarget)}</span>,
      subRight: s.achievementPct !== null
        ? <span className={`font-semibold ${getAchColor(kpiPaceRef, dark)}`} title={kpiOutTooltip}>{s.achievementPct.toFixed(1)}%</span>
        : "—",
    },
    {
      label: "Running (IoT)",
      value: String(s.runningCount),
      unit: `/ ${s.totalActiveMachines}`,
      badge: "",
      valueClass: dark ? "text-white" : "text-slate-900",
      subLeft: <span className={`font-semibold ${dark ? "text-emerald-400" : "text-emerald-600"}`}>{s.runningUtilPct}% {t("Active")}</span>,
      subRight: runningNotes.length > 0 ? <span className={dark ? "text-slate-500" : "text-slate-400"}>{runningNotes.join(" • ")}</span> : null,
    },
    {
      label: "Downtime",
      value: s.totalActiveMachines > 0 ? String(s.downtimeMin) : "—",
      unit: s.totalActiveMachines > 0 ? "min" : "",
      badge: "",
      valueClass: s.downtimeMin > 60 ? (dark ? "text-amber-400" : "text-amber-600") : (dark ? "text-white" : "text-slate-900"),
      subLeft: formatDelta(s.downtimeMin, ps?.downtimeMin, " min", false, dark),
      subRight: null,
    },
    {
      label: "Reject Rate",
      value: s.rejectRatePct !== null ? `${s.rejectRatePct.toFixed(2)}%` : "—",
      unit: "",
      badge: s.isQualityEstimated ? "Pending QC" : "",
      valueClass: dark ? "text-white" : "text-slate-900",
      subLeft: formatDelta(s.rejectRatePct, ps?.rejectRatePct, "%", false, dark),
      subRight: null,
    },
    {
      label: "Active Alarm",
      value: String(s.activeAlarms),
      unit: "",
      badge: "",
      valueClass: s.activeAlarms > 0 ? (dark ? "text-rose-400" : "text-rose-600") : (dark ? "text-emerald-400" : "text-emerald-600"),
      subLeft: formatDelta(s.activeAlarms, ps?.activeAlarms, "", false, dark),
      subRight: null,
    },
    {
      label: "Energy",
      value: s.energyKwh > 0 ? fmtInt(s.energyKwh) : "—",
      unit: s.energyKwh > 0 ? "kWh" : "",
      badge: s.energyKwh === 0 ? "No Meter" : "",
      valueClass: dark ? "text-white" : "text-slate-900",
      subLeft: s.energyPer1kPcs !== null
        ? <span className={`inline-flex items-center gap-1 ${dark ? "text-sky-300" : "text-sky-700"}`}><Zap size={12} />{s.energyPer1kPcs.toFixed(1)} kWh / 1k pcs</span>
        : <span className={dark ? "text-slate-500" : "text-slate-400"}>{t("Meter not installed")}</span>,
      subRight: null,
    },
  ] : [];

  const outerClass = isMonitor
    ? (dark
      ? "flex h-screen w-full flex-col overflow-hidden bg-[#0b1120] p-4 text-slate-100 antialiased md:p-5"
      : "flex h-screen w-full flex-col overflow-hidden bg-slate-50 p-4 text-slate-800 antialiased md:p-5")
    : ui.page;

  const plantLabel = effectivePlant === "ALL" ? t("All Plants") : `Plant ${effectivePlant}`;

  return (
    <div className={outerClass}>
      {isMonitor ? (
        <header className={ui.cx(
          "mb-3 flex shrink-0 flex-col gap-3 border-b pb-3 sm:flex-row sm:items-center sm:justify-between",
          dark ? "border-slate-800/90" : "border-slate-200",
        )}>
          <div className="flex items-center gap-3">
            <div className={ui.cx(
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border",
              dark ? "border-sky-500/30 bg-sky-500/15 text-sky-400" : "border-brand-200 bg-brand-50 text-brand-600",
            )}>
              <Activity size={18} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className={ui.cx("text-base font-bold tracking-wide uppercase md:text-lg", dark ? "text-white" : "text-slate-900")}>
                  {displayTitle || t("Factory Command Center")}
                </h1>
                <span className={ui.cx(
                  "rounded-md border px-2 py-0.5 text-xs font-semibold",
                  dark ? "border-sky-500/40 bg-sky-500/15 text-sky-300" : "border-brand-200 bg-brand-50 text-brand-700",
                )}>
                  {plantLabel}
                </span>
                {db && (
                  <span className={ui.cx(
                    "rounded-md border px-2 py-0.5 text-xs font-semibold",
                    dark ? "border-slate-700 bg-slate-800 text-slate-300" : "border-slate-200 bg-white text-slate-700",
                  )}>
                    Shift {db.meta.currentShift} • {db.meta.todayDate}
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs">
                {syncBadge}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className={ui.cx(
              "rounded-lg border px-3 py-1.5 text-xs font-semibold tabular-nums",
              dark ? "border-slate-800 bg-[#111927] text-slate-200" : "border-slate-200 bg-white text-slate-700",
            )}>
              {wibClock}
            </span>
            {onToggleFullscreen && (
              <button
                type="button"
                onClick={onToggleFullscreen}
                aria-label={t(isFullscreen ? "Exit fullscreen" : "Fullscreen")}
                className={ui.cx(
                  "inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors",
                  dark
                    ? "border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-700"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100",
                )}
              >
                {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                <span>{t(isFullscreen ? "Exit fullscreen" : "Fullscreen")}</span>
              </button>
            )}
          </div>
        </header>
      ) : (
        <>
          <PageHeader
            breadcrumb={[]}
            title="Factory Command Center"
            subtitle="See live machine status, OEE, output pace, alarms, and energy usage."
            actions={
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  aria-label={t("Date filter")}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  disabled={!db}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-brand-500 focus:outline-none"
                >
                  {db ? (
                    <>
                      <option value={db.meta.todayDate}>{t("Today")}: {db.meta.todayDate}</option>
                      <option value={db.meta.yesterdayDate}>{t("Yesterday")}: {db.meta.yesterdayDate}</option>
                    </>
                  ) : (
                    <option value="">{t("Loading dates...")}</option>
                  )}
                </select>

                <select
                  aria-label={t("Plant filter")}
                  value={plant}
                  onChange={(e) => setPlant(e.target.value)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-brand-500 focus:outline-none"
                >
                  <option value="ALL">Plant: {t("All")}</option>
                  {plants.map((p) => (
                    <option key={p} value={p}>Plant {p}</option>
                  ))}
                </select>

                <select
                  aria-label={t("Shift filter")}
                  value={shift}
                  onChange={(e) => setShift(e.target.value as ShiftFilter)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-brand-500 focus:outline-none"
                >
                  <option value="ALL">Shift: {t("All")}</option>
                  <option value="1">Shift 1 (07:00–15:00)</option>
                  <option value="2">Shift 2 (15:00–23:00)</option>
                  <option value="3">Shift 3 (23:00–07:00)</option>
                </select>

                <button
                  type="button"
                  onClick={() => setAutoRefresh((v) => !v)}
                  title={t("Auto-refresh every 30 seconds")}
                  className={ui.cx(
                    "inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors",
                    autoRefresh
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                      : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50",
                  )}
                >
                  <span className={ui.cx("h-2 w-2 rounded-full", autoRefresh ? "bg-emerald-500 animate-pulse" : "bg-slate-400")} />
                  <span>Auto 30s</span>
                </button>

                <button
                  type="button"
                  onClick={() => void loadData(true)}
                  disabled={isLoading}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60"
                >
                  <RefreshCw size={14} className={isLoading ? "animate-spin text-brand-600" : ""} />
                  <span>{t("Refresh")}</span>
                </button>
              </div>
            }
          />

          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs">
            {syncBadge}
          </div>
        </>
      )}

      {error && (
        <div
          role="alert"
          className={ui.cx(
            "mb-3 shrink-0 rounded-lg border px-3.5 py-2.5 text-xs",
            dark
              ? "border-rose-500/40 bg-rose-950/30 text-rose-200"
              : ui.bannerError,
          )}
        >
          {error}
        </div>
      )}

      {s?.isSyncStale && (
        <div className={ui.cx(
          "mb-3 flex shrink-0 items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs",
          dark
            ? "border-amber-500/40 bg-amber-950/30 text-amber-200"
            : "border-amber-200 bg-amber-50 text-amber-800",
        )}>
          <AlertTriangle size={15} className={ui.cx("shrink-0", dark ? "text-amber-400" : "text-amber-600")} />
          <span>
            <strong>{t("Sync warning")}:</strong> {t("All IoT machines have not received telemetry updates since")} {s.lastSyncAt}.
          </span>
        </div>
      )}

      {s && (
        <section className={ui.cx(
          "grid shrink-0 grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7",
          isMonitor ? "mb-3.5" : "mb-5",
        )}>
          {kpiCards.map((c) => (
            <div
              key={c.label}
              className={ui.cx(
                "flex min-h-[100px] flex-col justify-between rounded-xl border p-3.5",
                dark ? "border-slate-800/90 bg-[#111927]" : "border-slate-200 bg-white",
              )}
            >
              <div className="flex items-center justify-between gap-1">
                <span className={ui.cx("text-[11px] font-semibold tracking-wider uppercase", dark ? "text-slate-400" : "text-slate-500")}>{t(c.label)}</span>
                {c.badge && (
                  <span className={ui.cx(
                    "rounded border px-1.5 py-0.5 text-[10px] font-semibold",
                    dark ? "border-amber-500/30 bg-slate-800 text-amber-300" : "border-amber-200 bg-amber-50 text-amber-700",
                  )}>
                    {c.badge}
                  </span>
                )}
              </div>
              <div className="mt-1.5 flex items-baseline gap-1.5 tabular-nums">
                <span className={`text-2xl font-bold tracking-tight ${c.valueClass}`}>{c.value}</span>
                {c.unit && <span className={ui.cx("text-xs font-medium", dark ? "text-slate-400" : "text-slate-500")}>{c.unit}</span>}
              </div>
              <div className={ui.cx("mt-2 flex items-center justify-between gap-1 text-[11px] tabular-nums", dark ? "text-slate-400" : "text-slate-500")}>
                <div className="truncate">{c.subLeft}</div>
                {c.subRight && <div className="shrink-0">{c.subRight}</div>}
              </div>
            </div>
          ))}
        </section>
      )}

      <section className={isMonitor ? "flex min-h-0 flex-1 flex-col gap-3" : "space-y-3.5"}>
        <div className="flex shrink-0 flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-2">
            <Activity size={16} className={dark ? "text-sky-400" : "text-brand-600"} />
            <h2 className={ui.cx("text-xs font-bold tracking-wider uppercase", dark ? "text-slate-300" : "text-slate-700")}>
              {t("Machine Status Overview")} ({filteredCards.length})
            </h2>
          </div>

          {isMonitor && totalPages > 1 && (
            <div className="flex items-center gap-2 text-xs tabular-nums">
              <span className={ui.cx("font-medium", dark ? "text-slate-400" : "text-slate-500")}>
                {t("Page")} {safePageIdx + 1} / {totalPages}
              </span>
              <div className="flex items-center gap-1">
                {Array.from({ length: totalPages }, (_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`${t("Page")} ${idx + 1}`}
                    onClick={() => setPageIdx(idx)}
                    className={ui.cx(
                      "h-2 rounded-full transition-all",
                      idx === safePageIdx
                        ? (dark ? "w-5 bg-sky-400" : "w-5 bg-brand-600")
                        : (dark ? "w-2 bg-slate-700 hover:bg-slate-600" : "w-2 bg-slate-300 hover:bg-slate-400"),
                    )}
                  />
                ))}
              </div>
              <span className={ui.cx(
                "rounded border px-1.5 py-0.5 text-[10px] font-semibold",
                dark ? "border-slate-700 bg-slate-800/80 text-slate-300" : "border-slate-200 bg-white text-slate-600",
              )}>
                5s
              </span>
            </div>
          )}

          {!isMonitor && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search size={14} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t("Search machine / product...")}
                  className="h-8 w-52 rounded-lg border border-slate-200 bg-white pr-3 pl-8 text-xs text-slate-700 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {STATUS_PILLS.map((pill) => {
                  const active = statusFilter === pill.value;
                  return (
                    <button
                      key={pill.value}
                      type="button"
                      onClick={() => setStatusFilter(pill.value)}
                      className={ui.cx(
                        "rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
                        active
                          ? "border-brand-300 bg-brand-50 text-brand-700"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900",
                      )}
                    >
                      {t(pill.label)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div ref={gridWrapRef} className={isMonitor ? "min-h-0 flex-1 overflow-hidden" : undefined}>
        <div className={ui.cx(
          "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5",
          isMonitor ? "gap-3" : "gap-3.5",
        )}>
          {visibleCards.map((m) => {
            const st = getCardStyle(m, dark);
            const isClickable = !isMonitor && m.status !== "INACTIVE" && m.status !== "NO_IOT";
            const achLabel = m.isPaceAch ? "Pace Ach." : "Achievement";
            const achTitle = m.isPaceAch
              ? `${t("Target until now")}: ${fmtInt(m.elapsedTargetQty)} pcs (${t("Shift")}: ${fmtInt(m.targetQty)} pcs)`
              : (m.targetQty ? `${t("Shift target")}: ${fmtInt(m.targetQty)} pcs` : "");

            return (
              <button
                key={m.machineId}
                type="button"
                disabled={!isClickable}
                onClick={() => {
                  if (!isClickable) return;
                  navigate(`/dashboard/machines/${m.machineId}?date=${encodeURIComponent(effectiveDate)}&shift=${encodeURIComponent(effectiveShift)}`);
                }}
                className={ui.cx(
                  "group flex w-full flex-col justify-between rounded-xl border text-left transition-all duration-150",
                  isMonitor ? "min-h-[206px] p-3.5" : "min-h-[214px] p-4",
                  isClickable ? "cursor-pointer hover:-translate-y-0.5 hover:shadow-md" : "cursor-default",
                  st.border,
                )}
              >
                <div>
                  <div className={ui.cx(
                    "flex items-center justify-between gap-2 border-b",
                    isMonitor ? "pb-2" : "pb-3",
                    dark ? "border-slate-800/80" : "border-slate-100",
                  )}>
                    <div className="flex min-w-0 items-center gap-2">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${st.dot}`} />
                      <span
                        className={ui.cx(
                          "truncate text-sm font-bold",
                          m.status === "INACTIVE"
                            ? (dark ? "text-slate-400" : "text-slate-500")
                            : (dark ? "text-slate-100" : "text-slate-900"),
                        )}
                        title={m.code}
                      >
                        {m.code}
                      </span>
                    </div>
                    <span className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase ${st.badge}`}>
                      {st.badgeLabel}
                    </span>
                  </div>

                  <div className={ui.cx("text-xs tabular-nums", isMonitor ? "mt-2 space-y-1" : "mt-3 space-y-1.5")}>
                    {m.status === "INACTIVE" ? (
                      <div className="flex flex-col items-center justify-center gap-1.5 py-5 text-center text-slate-400">
                        <PowerOff size={20} className={dark ? "text-slate-400" : "text-slate-400"} />
                        <span className={ui.cx("text-xs font-medium", dark ? "text-slate-300" : "text-slate-500")}>{t("Machine Deactivated")}</span>
                        <span className={ui.cx("text-[10px]", dark ? "text-slate-400" : "text-slate-400")}>{t("Excluded from KPI")}</span>
                      </div>
                    ) : m.status === "NO_IOT" ? (
                      <>
                        {m.product ? (
                          <>
                            <div className="flex justify-between gap-2">
                              <span className={ui.cx("shrink-0", dark ? "text-slate-400" : "text-slate-500")}>{t("Planned")}</span>
                              <span className={ui.cx("truncate text-right font-medium", dark ? "text-slate-200" : "text-slate-800")} title={m.product}>{m.product}</span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className={dark ? "text-slate-400" : "text-slate-500"}>{t("Shift target")}</span>
                              <span className={ui.cx("font-medium", dark ? "text-slate-300" : "text-slate-700")}>{m.targetQty ? `${fmtInt(m.targetQty)} pcs` : "—"}</span>
                            </div>
                          </>
                        ) : (
                          <div>
                            <p className={ui.cx("text-[10px] tracking-wider uppercase", dark ? "text-slate-500" : "text-slate-400")}>
                              {m.isMaintenance ? t("Maintenance Window") : t("Schedule")}
                            </p>
                            <p
                              className={ui.cx(
                                "mt-0.5 line-clamp-2 text-xs font-medium",
                                m.isMaintenance
                                  ? (dark ? "text-sky-300" : "text-sky-700")
                                  : (dark ? "text-slate-300" : "text-slate-700"),
                              )}
                              title={m.nextWo ?? ""}
                            >
                              {m.nextWo ?? t("No Scheduled WO")}
                            </p>
                          </div>
                        )}
                        <div className={ui.cx(
                          "mt-2.5 flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-[11px]",
                          dark
                            ? "border-indigo-500/20 bg-indigo-950/30 text-indigo-300/90"
                            : "border-indigo-200 bg-indigo-50/80 text-indigo-700",
                        )}>
                          <Info size={14} className={ui.cx("shrink-0", dark ? "text-indigo-400" : "text-indigo-500")} />
                          <span>{t("IoT sensor not installed")}</span>
                        </div>
                      </>
                    ) : m.status === "IDLE" ? (
                      <div className="py-3">
                        <p className={ui.cx("text-[11px] tracking-wider uppercase", dark ? "text-slate-500" : "text-slate-400")}>
                          {m.isMaintenance ? t("Maintenance Window") : t("Next WO")}
                        </p>
                        <p
                          className={ui.cx(
                            "mt-1 line-clamp-2 text-xs font-semibold",
                            m.isMaintenance
                              ? (dark ? "text-sky-300" : "text-sky-700")
                              : (dark ? "text-amber-200" : "text-amber-700"),
                          )}
                          title={m.nextWo ?? ""}
                        >
                          {m.nextWo ?? t("No Scheduled WO")}
                        </p>
                      </div>
                    ) : m.status === "OFFLINE" ? (
                      <div className={ui.cx("flex flex-col items-center justify-center gap-1.5 py-4", dark ? "text-slate-500" : "text-slate-400")}>
                        <WifiOff size={20} />
                        <span className="text-xs font-medium">{t("Connection Lost")}</span>
                      </div>
                    ) : (
                      <>
                        <div className="flex justify-between gap-2">
                          <span className={ui.cx("shrink-0", dark ? "text-slate-400" : "text-slate-500")}>{t("Product")}</span>
                          <span className={ui.cx("truncate text-right font-medium", dark ? "text-slate-100" : "text-slate-900")} title={m.product ?? ""}>{m.product ?? "—"}</span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className={dark ? "text-slate-400" : "text-slate-500"}>{t("Output")}</span>
                          <span className={ui.cx("font-semibold", dark ? "text-slate-100" : "text-slate-900")}>{m.output !== null ? `${fmtInt(m.output)} pcs` : "—"}</span>
                        </div>
                        <div className="flex justify-between gap-2" title={achTitle}>
                          <span className={dark ? "text-slate-400" : "text-slate-500"}>{achLabel}</span>
                          <span className={`font-semibold ${getAchColor(m.achievementPct, dark)}`}>
                            {m.achievementPct !== null ? `${m.achievementPct.toFixed(1)}%` : "—"}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className={dark ? "text-slate-400" : "text-slate-500"}>{t("Cycle Time")}</span>
                          <span className={ui.cx("font-medium", dark ? "text-slate-200" : "text-slate-700")}>
                            {m.cycleTimeSec !== null ? `${m.cycleTimeSec.toFixed(2)} sec` : "—"}
                          </span>
                        </div>
                      </>
                    )}

                    {m.status !== "INACTIVE" && m.status !== "NO_IOT" && (
                      <div className="flex justify-between gap-2 pt-1">
                        <span className={dark ? "text-slate-400" : "text-slate-500"}>Health Score</span>
                        <span className={`font-bold ${getHealthColor(m.healthScore, dark)}`}>
                          {m.healthScore !== null ? `${m.healthScore} / 100` : "—"}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className={ui.cx(
                  "flex items-center border-t",
                  isMonitor ? "mt-2 min-h-[22px] pt-1.5" : "mt-3 min-h-[26px] pt-2",
                  dark ? "border-slate-800/60" : "border-slate-100",
                )}>
                  {m.topAlert ? (
                    <div className={ui.cx(
                      "flex items-center gap-1.5 truncate text-[11px] font-semibold",
                      m.topAlert.severity === "CRITICAL"
                        ? (dark ? "text-rose-400" : "text-rose-600")
                        : (dark ? "text-amber-400" : "text-amber-600"),
                    )}>
                      <span>⚠</span>
                      <span className="truncate" title={m.topAlert.message}>{m.topAlert.message}</span>
                    </div>
                  ) : (
                    <div className={ui.cx("flex w-full items-center justify-between text-[11px]", dark ? "text-slate-500" : "text-slate-400")}>
                      <span>{m.plant} • {m.brand}</span>
                      {m.status === "INACTIVE" ? (
                        <span className={dark ? "text-slate-400" : undefined}>{t("Non-Operational")}</span>
                      ) : m.status === "NO_IOT" ? (
                        <span className={dark ? "text-indigo-400/70" : "text-indigo-600"}>{t("Manual / Schedule Only")}</span>
                      ) : isMonitor ? null : (
                        <span className={ui.cx("font-medium opacity-0 transition-opacity group-hover:opacity-100", dark ? "text-sky-400" : "text-brand-600")}>
                          {t("Open Cockpit")} →
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {!isLoading && db && filteredCards.length === 0 && (
          <div className={ui.cx(
            "rounded-xl border p-10 text-center text-xs",
            dark ? "border-slate-800 bg-[#111927]/70 text-slate-400" : "border-slate-200 bg-white text-slate-500",
          )}>
            {t("No machines match the current filter.")}
          </div>
        )}
        </div>

        <footer className={ui.cx(
          "flex shrink-0 flex-wrap items-center justify-between gap-3 border-t pt-3 text-[11px]",
          dark ? "border-slate-800/60 text-slate-400" : "border-slate-200 text-slate-500",
        )}>
          <span className={dark ? "text-slate-500" : undefined}>
            {t("Source: Master & Schedule + Real-time PLC IoT Telemetry • KPI calculated from IoT-enabled machines")}
          </span>
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-full ${dark ? "bg-emerald-400" : "bg-emerald-500"}`} /> Good / Running</span>
            <span className="inline-flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-full ${dark ? "bg-amber-400" : "bg-amber-500"}`} /> Attention / Idle</span>
            <span className="inline-flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-full ${dark ? "bg-sky-400" : "bg-sky-500"}`} /> Maintenance / Setup</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Problem / Stopped</span>
            <span className="inline-flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-full ${dark ? "bg-slate-500" : "bg-slate-400"}`} /> Offline</span>
            <span className="inline-flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-full ${dark ? "bg-indigo-400/70" : "bg-indigo-500"}`} /> No IoT</span>
            <span className="inline-flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-full border ${dark ? "border-slate-500" : "border-slate-400"} bg-transparent`} /> Inactive</span>
          </div>
        </footer>
      </section>
    </div>
  );
}
