import { useEffect, useRef } from "react";
import { Bell, CheckCircle2, ClipboardList, Clock3, LoaderCircle, Menu, PanelLeftClose, PanelLeftOpen, TriangleAlert, XCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { AccountMenu } from "./AccountMenu";
import { useScheduleOptimization } from "../hooks/useScheduleOptimization";
import { formatDateTime } from "../utils/dateFormat";
import { t, useLanguage } from "../i18n";

interface Props {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onOpenMobile: () => void;
}

export function Topbar({ collapsed, onToggleCollapsed, onOpenMobile }: Props) {
  const language = useLanguage();
  const notificationRef = useRef<HTMLDetailsElement>(null);
  const navigate = useNavigate();
  const optimization = useScheduleOptimization();
  const unread = optimization.jobs.some((job) => !job.isRead &&
    job.status !== "Queued" && job.status !== "Processing");

  useEffect(() => {
    const dismiss = (event: PointerEvent) => {
      const notification = notificationRef.current;
      if (notification?.open && !notification.contains(event.target as Node)) notification.open = false;
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, []);

  return (
    <header className="sticky top-0 z-[25] flex h-13.25 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-5">
      <button type="button" onClick={onOpenMobile} aria-label={t("Open menu")} className="flex items-center gap-1.5 rounded-md px-1.5 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 lg:hidden">
        <Menu size={15} />
        <span>{t("Menu")}</span>
      </button>
      <button
        type="button"
        onClick={onToggleCollapsed}
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        className="hidden items-center gap-1.5 rounded-md px-1.5 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 lg:flex"
      >
        {collapsed ? <PanelLeftOpen size={14} /> : <PanelLeftClose size={14} />}
        <span>{t(collapsed ? "Expand" : "Collapse")}</span>
      </button>

      <div className="flex items-center gap-2">
        <details
          ref={notificationRef}
          className="group relative [&>summary::-webkit-details-marker]:hidden"
          onToggle={(event) => {
            if (event.currentTarget.open) {
              void optimization.refresh().catch(() => undefined);
              return;
            }
            optimization.markRead(optimization.jobs
              .filter((job) => job.status !== "Queued" && job.status !== "Processing")
              .map((job) => job.id));
          }}
        >
          <summary className="relative flex h-8 w-8 cursor-pointer list-none items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600" aria-label={t("Optimization notifications")}>
            {optimization.busy
              ? <LoaderCircle size={16} className="animate-spin text-brand-600" />
              : <Bell size={16} />}
            {unread && <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-red-500 ring-2 ring-white" />}
          </summary>
          <section className="fixed inset-x-4 top-15 z-20 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg shadow-slate-200/60 sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(100%+0.5rem)] sm:w-88">
            <p className="border-b border-slate-100 px-4 py-3 text-sm font-semibold text-slate-900">{t("Optimasi jadwal")}</p>
            <div className="max-h-96 overflow-y-auto">
              {optimization.jobs.length === 0 && <p className="px-4 py-5 text-xs text-slate-500">{t("Belum ada hasil optimasi.")}</p>}
              {optimization.jobs.map((job) => {
                const active = job.status === "Queued" || job.status === "Processing";
                const status = active
                  ? { title: "Sedang diproses", copy: "Hasil akan muncul setelah AI selesai.", Icon: LoaderCircle, color: "text-brand-600" }
                  : job.status === "Ready" && !job.isLatest
                    ? { title: "Digantikan optimasi baru", copy: "Gunakan hasil penyusunan jadwal terbaru.", Icon: Clock3, color: "text-slate-500" }
                  : job.status === "Ready" && job.canApply
                    ? job.errorMessage && !job.errorMessage.startsWith("AI belum mengembalikan jadwal Buffer")
                      ? { title: "Jadwal belum tersimpan", copy: job.errorMessage, Icon: TriangleAlert, color: "text-amber-600" }
                      : { title: "Siap diperiksa", copy: job.errorMessage ?? (language === "id-ID" ? `Bisa diterapkan sampai ${formatDateTime(job.applyUntil!)} WIB.` : `Can be applied until ${formatDateTime(job.applyUntil!)} WIB.`), Icon: ClipboardList, color: "text-brand-600" }
                    : job.status === "Ready"
                      ? { title: "Hari produksi sudah berganti", copy: "Hasil tetap tersimpan, tetapi tidak dapat diterapkan.", Icon: Clock3, color: "text-slate-500" }
                      : job.status === "Applied"
                        ? { title: "Sudah diterapkan", copy: "Jadwal produksi sudah diperbarui.", Icon: CheckCircle2, color: "text-emerald-600" }
                        : job.status === "Stale"
                          ? { title: "Jadwal berubah", copy: job.errorMessage ?? "Hasil ini tidak dapat diterapkan.", Icon: TriangleAlert, color: "text-amber-600" }
                          : { title: "Optimasi gagal", copy: job.errorMessage?.replace(/^Optimasi gagal\s*/i, "") || "Layanan AI belum dapat menyelesaikan optimasi.", Icon: XCircle, color: "text-red-600" };
                  if (/(?:log API|callback|SqlException|DbUpdateException|System\.|stack trace|Invalid column)/i.test(status.copy))
                    status.copy = language === "id-ID" ? "Jadwal belum berhasil disimpan. Muat ulang halaman dan periksa jadwal terbaru. Jika tetap gagal, hubungi administrator dan sebutkan waktu kejadiannya." : "The schedule could not be saved. Reload and check the latest schedule. If it still fails, tell an administrator when it happened.";
                const StatusIcon = status.Icon;
                return <div key={job.id} className="flex gap-3 border-b border-slate-100 px-4 py-3 last:border-b-0">
                  <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-slate-50 ${status.color}`}>
                    <StatusIcon size={16} className={active ? "animate-spin" : ""} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900">{t(status.title)}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{t("Oleh")} {job.requestedBy} · {formatDateTime(job.createdAt)} WIB</p>
                    <p className="mt-1 whitespace-pre-line text-xs leading-5 text-slate-500">{t(status.copy)}</p>
                    {job.status === "Ready" && job.canApply && <button type="button" className="mt-2 text-xs font-semibold text-brand-600 hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600" onClick={() => {
                      if (notificationRef.current) notificationRef.current.open = false;
                      navigate(`/schedule?optimizationJob=${job.id}`);
                    }}>{t("Review schedule")}</button>}
                  </div>
                </div>;
              })}
            </div>
          </section>
        </details>

        <AccountMenu onOpen={() => {
          if (notificationRef.current) notificationRef.current.open = false;
        }} />
      </div>
    </header>
  );
}
