import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { MonitorOff } from "lucide-react";
import { API_URL } from "../../api/client";
import { MONITOR_DASHBOARDS } from "../../dashboard/registry";
import type { PublicMonitorPayload } from "../../dashboard/types";
import { t, useLanguage } from "../../i18n";

export function PublicMonitorPage() {
  useLanguage();
  const { code = "" } = useParams();
  const [payload, setPayload] = useState<PublicMonitorPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(
    () => typeof document !== "undefined" && Boolean(document.fullscreenElement),
  );

  const loadMonitor = useCallback(async () => {
    try {
      const response = await fetch(`${API_URL}/monitor/${encodeURIComponent(code)}`);
      if (response.status === 404) {
        setUnavailable(true);
        setPayload(null);
        setError(null);
        return;
      }

      const body = await response.json().catch(() => null) as {
        success?: boolean;
        message?: string;
        data?: PublicMonitorPayload;
      } | null;

      if (!response.ok || !body?.success || !body.data) {
        throw new Error(body?.message || t("Gagal memuat data monitor."));
      }

      setUnavailable(false);
      setPayload(body.data);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("Gagal memuat data monitor."));
    } finally {
      setLoading(false);
    }
  }, [code]);

  useEffect(() => {
    setLoading(true);
    void loadMonitor();
  }, [loadMonitor]);

  useEffect(() => {
    if (unavailable) return;
    const intervalMs = (payload?.display.refreshIntervalSec ?? 30) * 1000;
    const timer = window.setInterval(() => {
      void loadMonitor();
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [loadMonitor, payload?.display.refreshIntervalSec, unavailable]);

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    void document.documentElement.requestFullscreen?.()?.catch(() => undefined);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen?.();
    } else {
      void document.documentElement.requestFullscreen?.();
    }
  }, []);

  if (unavailable) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 p-6 text-slate-200">
        <div className="max-w-md rounded-2xl border border-slate-800 bg-[#111927] p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-slate-700 bg-slate-800 text-slate-400">
            <MonitorOff size={22} />
          </div>
          <h1 className="mt-4 text-lg font-bold text-white">{t("Monitor display unavailable")}</h1>
          <p className="mt-2 text-xs text-slate-400">
            {t("This monitor link is invalid, revoked, or currently disabled by an administrator.")}
          </p>
        </div>
      </div>
    );
  }

  if (!payload && loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0b1120] text-sm text-slate-400">
        {t("Loading monitor display...")}
      </div>
    );
  }

  if (!payload) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0b1120] p-6 text-sm text-rose-300">
        {error ?? t("Monitor display unavailable")}
      </div>
    );
  }

  const renderDashboard = MONITOR_DASHBOARDS[payload.display.dashboardKey];
  if (!renderDashboard) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0b1120] p-6 text-sm text-rose-300">
        {t("Unsupported dashboard configuration.")}
      </div>
    );
  }

  return (
    <>
      {renderDashboard({
        payload,
        loading,
        error,
        isFullscreen,
        onToggleFullscreen: toggleFullscreen,
      })}
    </>
  );
}
