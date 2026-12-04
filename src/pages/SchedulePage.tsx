import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Check, LoaderCircle, WandSparkles, X } from "lucide-react";
import { useModulePermissions } from "../auth/permissions";
import { PageHeader } from "../components/PageHeader";
import { notify } from "../components/Notification";
import { ScheduleDetailDrawer } from "../components/ScheduleDetailDrawer";
import { ScheduleGrid } from "../components/ScheduleGrid";
import { getOrderPage } from "../hooks/useOrders";
import { useProduction } from "../hooks/useProduction";
import { useScheduleOptimization } from "../hooks/useScheduleOptimization";
import { JobStatus, MaintenanceType } from "../types";
import type { MaintenanceWindow, Order, ScheduleJob } from "../types";
import { addWibDays, formatDateTime, wibInputDate, wibInputDateTime, wibInputTime, wibStartOfDay } from "../utils/dateFormat";
import { parseOptimizationResponse } from "../utils/optimization";
import type { OptimizedSchedule } from "../utils/optimization";
import { StatsRow, StatCard } from "../ui/StatCard";
import * as ui from "../ui/classNames";
import { t, useLanguage } from "../i18n";

interface MoveNotice {
  jobId: string;
  machineId: string;
  previousMachineId: string;
  previousStart: Date;
  startAt: Date;
  durationMs: number;
  editing: boolean;
  editDate: string;
  editTime: string;
  previousStartsAt: Record<string, string>;
}

const inputDate = wibInputDate;
const inputTime = wibInputTime;
export function SchedulePage() {
  const language = useLanguage();
  const canUpdateSchedule = useModulePermissions("schedule").update;
  const maintenanceAccess = useModulePermissions("maintenance");
  const optimization = useScheduleOptimization();
  const [searchParams, setSearchParams] = useSearchParams();
  const reviewedJobId = useRef<number | null>(null);
  const [weekOffset, setWeekOffset] = useState(0);
  const weekStart = useMemo(() => addWibDays(wibStartOfDay(), weekOffset * 7), [weekOffset]);
  const weekEnd = useMemo(() => addWibDays(weekStart, 7), [weekStart]);
  const { machines, scheduleJobs, maintenanceWindows, moveJob, updateJob, updateMaintenanceWindow, addCorrectiveMaintenance, getScheduleJob, getSetupJobs, getMaintenanceWindow, loadOptimizationContext, applyOptimizationResponse, isLoading } = useProduction({
    machines: { page: 1, pageSize: 100 },
    maintenance: { page: 1, pageSize: 100, startAt: weekStart, endAt: weekEnd },
    schedules: { startAt: weekStart, endAt: weekEnd },
  });
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [selectedMaintenanceId, setSelectedMaintenanceId] = useState<string | null>(null);
  const [linkedMaintenanceJob, setLinkedMaintenanceJob] = useState<{ maintenanceId: string; job: ScheduleJob } | null>(null);
  const [linkedSetupMaintenance, setLinkedSetupMaintenance] = useState<MaintenanceWindow | null>(null);
  const [moveNotice, setMoveNotice] = useState<MoveNotice | null>(null);
  const [movingJob, setMovingJob] = useState(false);
  const [applyingOptimization, setApplyingOptimization] = useState(false);
  const [submittingOptimization, setSubmittingOptimization] = useState(false);
  const [optimizationStage, setOptimizationStage] = useState<"apply" | null>(null);
  const [optimizationConfirmation, setOptimizationConfirmation] = useState<{
    jobId: number;
    applyUntil: string;
    orders: Order[];
    deleteCount: number;
    candidate: OptimizedSchedule;
    inputDeliveryDates: Record<string, string | null>;
  } | null>(null);

  useEffect(() => {
    if (!moveNotice || moveNotice.editing || movingJob) return;
    const timer = window.setTimeout(() => setMoveNotice(null), 4_000);
    return () => window.clearTimeout(timer);
  }, [moveNotice, movingJob]);

  const selectedJob = scheduleJobs.find((job) => job.id === selectedJobId) ?? null;
  const selectedMaintenance = maintenanceWindows.find((window) => window.id === selectedMaintenanceId) ?? null;
  const visibleSelectedSetupMaintenance = selectedJob ? maintenanceWindows.find((window) =>
    window.type === MaintenanceType.Setup &&
    (window.id === selectedJob.setupMaintenanceId ||
      window.affectedScheduleId === selectedJob.id ||
      (window.machineId === selectedJob.machineId && Date.parse(window.endAt) === Date.parse(selectedJob.startAt)))
  ) : undefined;
  useEffect(() => {
    const setupId = selectedJob?.setupMaintenanceId;
    if (!setupId || visibleSelectedSetupMaintenance) return;
    let active = true;
    void getMaintenanceWindow(setupId).then((window) => {
      if (active && window) setLinkedSetupMaintenance(window);
    });
    return () => { active = false; };
  }, [getMaintenanceWindow, selectedJob?.setupMaintenanceId, visibleSelectedSetupMaintenance]);
  const selectedSetupMaintenance = visibleSelectedSetupMaintenance ??
    (linkedSetupMaintenance && linkedSetupMaintenance.id === selectedJob?.setupMaintenanceId
      ? linkedSetupMaintenance
      : undefined);
  const selectedCorrectiveMaintenance = selectedJob ? maintenanceWindows.find((window) =>
    window.type === MaintenanceType.Corrective && window.affectedScheduleId === selectedJob.id
  ) : undefined;
  const visibleSelectedMaintenanceJob = selectedMaintenance ? scheduleJobs.find((job) =>
    selectedMaintenance.affectedScheduleId === job.id ||
    (selectedMaintenance.type === MaintenanceType.Setup && selectedMaintenance.machineId === job.machineId &&
      Date.parse(selectedMaintenance.endAt) === Date.parse(job.startAt))
  ) : undefined;
  useEffect(() => {
    const maintenanceId = selectedMaintenance?.id;
    const scheduleId = selectedMaintenance?.affectedScheduleId;
    if (!maintenanceId || !scheduleId || visibleSelectedMaintenanceJob) return;
    let active = true;
    void getScheduleJob(scheduleId).then((job) => {
      if (active && job) setLinkedMaintenanceJob({ maintenanceId, job });
    });
    return () => { active = false; };
  }, [getScheduleJob, selectedMaintenance?.affectedScheduleId, selectedMaintenance?.id, visibleSelectedMaintenanceJob]);
  const selectedMaintenanceJob = visibleSelectedMaintenanceJob ??
    (linkedMaintenanceJob && linkedMaintenanceJob.maintenanceId === selectedMaintenance?.id ? linkedMaintenanceJob.job : undefined);
  const selectedMachine = machines.find((machine) => machine.id === (selectedJob?.machineId ?? selectedMaintenance?.machineId));
  const stats = useMemo(() => {
    const active = machines.filter((machine) => machine.isActive).length;
    const inProgress = scheduleJobs.filter((job) => job.status === JobStatus.ProductionProgress).length;
    const overdue = scheduleJobs.filter((job) => job.status !== JobStatus.ProductionComplete && new Date(job.endAt).getTime() > new Date(job.deliveryDate).getTime()).length;
    return { active, total: machines.length, inProgress, overdue, jobs: scheduleJobs.length };
  }, [machines, scheduleJobs]);

  const loadOrders = async () => {
    const firstPage = await getOrderPage({ page: 1, pageSize: 100 });
    const otherPages = await Promise.all(Array.from({ length: firstPage.totalPages - 1 }, (_, index) => getOrderPage({ page: index + 2, pageSize: 100 })));
    return [firstPage, ...otherPages].flatMap((page) => page.items);
  };

  const optimizeSchedule = async () => {
    setSubmittingOptimization(true);
    try {
      await optimization.start();
    } catch (cause) {
      notify("error", cause instanceof Error ? cause.message : "Optimasi gagal\n\nCoba jalankan Optimize Schedule kembali.");
    } finally {
      setSubmittingOptimization(false);
    }
  };

  const optimizationJobId = Number(searchParams.get("optimizationJob"));
  useEffect(() => {
    if (!optimizationJobId) { reviewedJobId.current = null; return; }
    if (!Number.isInteger(optimizationJobId) || optimizationJobId <= 0 || reviewedJobId.current === optimizationJobId) return;
    reviewedJobId.current = optimizationJobId;
    const next = new URLSearchParams(searchParams);
    next.delete("optimizationJob");
    setSearchParams(next, { replace: true });
    if (!canUpdateSchedule) {
      notify("warning", "Tidak ada izin menerapkan jadwal\n\nAkun Anda hanya dapat melihat jadwal. Hubungi administrator jika perlu mengubahnya.");
      return;
    }
    void (async () => {
      try {
        const detail = await optimization.get(optimizationJobId);
        if (detail.job.status === "Expired" || detail.job.status === "Stale") {
          await optimization.refresh().catch(() => undefined);
          throw new Error(detail.job.errorMessage ?? "Hasil optimasi sudah kedaluwarsa\n\nJalankan Optimize Schedule kembali menggunakan jadwal terbaru.");
        }
        if (detail.job.status === "Applied") throw new Error("Hasil optimasi sudah diterapkan\n\nMuat ulang jadwal untuk melihat perubahan yang tersimpan.");
        if (detail.job.status === "Ready" && !detail.job.isLatest)
          throw new Error("Hasil optimasi sudah digantikan\n\nAda optimasi lebih baru. Periksa hasil terbaru dari notifikasi.");
        if (detail.job.status === "Ready" && !detail.job.canApply)
          throw new Error("Hari produksi sudah berganti\n\nHasil optimasi tetap ada di notifikasi, tetapi tidak dapat diterapkan setelah pukul 08:00 WIB pada hari produksi berikutnya.");
        if (!detail.response) throw new Error(detail.job.errorMessage ?? "Hasil optimasi belum siap\n\nTunggu notifikasi selesai, lalu buka hasilnya kembali.");
        const [orders, context] = await Promise.all([loadOrders(), loadOptimizationContext()]);
        const candidate = parseOptimizationResponse(detail.response)[0];
        const inputOrders = (detail.request as { orders?: Array<{ itemId: string; deliveryDate: string | null }> })?.orders;
        if (!Array.isArray(inputOrders)) throw new Error("Data penyusunan jadwal belum lengkap\n\nJalankan Optimize Schedule kembali.");
        const inputDeliveryDates = Object.fromEntries(inputOrders.map((row) => [row.itemId, row.deliveryDate]));
        const returnedItemIds = new Set(candidate.orderSchedules.map((row) => row.itemId));
        const hasBufferResult = candidate.orderSchedules.some((row) => row.itemId.startsWith("B-"));
        const activeCorrectiveScheduleIds = new Set(context.maintenance
          .filter((window) => window.type === MaintenanceType.Corrective && window.affectedScheduleId && Date.parse(window.endAt) > Date.now())
          .map((window) => window.affectedScheduleId));
        const startedSetupIds = new Set(context.jobs
          .filter((job) => job.setupMaintenanceId && Date.parse(job.startAt) <= Date.now() && Date.parse(job.endAt) > Date.now())
          .map((job) => job.setupMaintenanceId));
        context.maintenance.filter((window) => window.type === MaintenanceType.Setup &&
          Date.parse(window.startAt) <= Date.now() && Date.parse(window.endAt) > Date.now())
          .forEach((window) => startedSetupIds.add(window.id));
        const deleteCount = context.jobs.filter((job) =>
          (job.orderLineId || hasBufferResult && job.bufferId) && !job.isLocked && job.status === JobStatus.Open && Date.parse(job.startAt) > Date.now() &&
          !startedSetupIds.has(job.setupMaintenanceId) &&
          !activeCorrectiveScheduleIds.has(job.id) && !returnedItemIds.has(job.orderLineId ? `O-${job.orderLineId}` : `B-${job.bufferId}-${job.bufferSequenceNo}`)
        ).length;
        setOptimizationConfirmation({
          jobId: optimizationJobId,
          applyUntil: detail.job.applyUntil!,
          orders,
          deleteCount,
          candidate,
          inputDeliveryDates,
        });
        await optimization.refresh().catch(() => undefined);
      } catch (cause) {
        reviewedJobId.current = null;
        notify("error", cause instanceof Error ? cause.message : "Hasil optimasi tidak dapat dibuka\n\nMuat ulang dan periksa status optimasi.");
      }
    })();
  }, [canUpdateSchedule, optimization, optimizationJobId, searchParams, setSearchParams]);

  useEffect(() => {
    if (!optimizationConfirmation || !optimization.latest || optimization.latest.id <= optimizationConfirmation.jobId) return;
    setOptimizationConfirmation(null);
    notify("warning", "Hasil optimasi sudah digantikan\n\nAda optimasi lebih baru. Periksa hasil terbaru dari notifikasi.");
  }, [optimization.latest?.id, optimizationConfirmation?.jobId]);

  const confirmOptimization = async () => {
    if (!optimizationConfirmation || applyingOptimization) return;
    const confirmation = optimizationConfirmation;
    if (Date.now() >= Date.parse(confirmation.applyUntil)) {
      setOptimizationConfirmation(null);
      notify("error", "Hari produksi sudah berganti\n\nHasil optimasi tidak dapat diterapkan setelah pukul 08:00 WIB pada hari produksi berikutnya.");
      return;
    }
    setOptimizationConfirmation(null);
    setApplyingOptimization(true);
    setOptimizationStage("apply");
    try {
      await applyOptimizationResponse(confirmation.jobId, confirmation.orders, confirmation.candidate, confirmation.inputDeliveryDates);
      await optimization.refresh().catch(() => undefined);
    } finally {
      setApplyingOptimization(false);
      setOptimizationStage(null);
    }
  };

  const handleJobMoved = async (jobId: string, machineId: string, droppedStart: Date) => {
    const job = scheduleJobs.find((row) => row.id === jobId);
    if (!job || movingJob) return;
    const durationMs = new Date(job.endAt).getTime() - new Date(job.startAt).getTime();
    const startAt = droppedStart;
    setMovingJob(true);
    const previousStartsAt = await moveJob(jobId, machineId, startAt).finally(() => setMovingJob(false));
    if (!previousStartsAt) return;
    setMoveNotice({
      jobId,
      machineId,
      previousMachineId: job.machineId,
      previousStart: new Date(job.startAt),
      startAt,
      durationMs,
      editing: false,
      editDate: inputDate(startAt),
      editTime: inputTime(startAt),
      previousStartsAt,
    });
  };

  const editedStart = moveNotice ? moveNotice.editDate === inputDate(moveNotice.startAt) && moveNotice.editTime === inputTime(moveNotice.startAt)
    ? moveNotice.startAt : new Date(wibInputDateTime(moveNotice.editDate, moveNotice.editTime)) : undefined;
  const editedEnd = editedStart && moveNotice && !Number.isNaN(editedStart.getTime()) ? new Date(editedStart.getTime() + moveNotice.durationMs) : undefined;
  const invalidEdit = !editedStart || !editedEnd || Number.isNaN(editedStart.getTime());

  return (
    <div className={ui.page}>
      <PageHeader
        breadcrumb={[]}
        title="Production Schedule"
        subtitle="See when each machine will run an order or stop for maintenance."
        actions={canUpdateSchedule ? <button type="button" disabled={applyingOptimization || submittingOptimization || optimization.busy} onClick={() => void optimizeSchedule()} className={ui.btnSecondary}><WandSparkles size={14} />{t(optimization.busy ? "Making new schedule..." : submittingOptimization ? "Starting..." : "Optimize Schedule")}</button> : undefined}
      />

      {optimizationStage && (
        <div role="status" aria-live="polite" className="fixed inset-0 z-[70] flex items-center justify-center bg-white/75 backdrop-blur-[1px]">
          <div className="flex items-center gap-2.5 text-sm font-medium text-slate-700">
            <LoaderCircle size={20} className="animate-spin text-brand-600" />

            {t("Applying schedule...")}
          </div>
        </div>
      )}

      {optimizationConfirmation && (
        <div className="notification-backdrop fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/20 px-4" onMouseDown={(event) => event.target === event.currentTarget && setOptimizationConfirmation(null)}>
          <section role="dialog" aria-modal="true" aria-labelledby="optimization-confirm-title" aria-describedby="optimization-confirm-message" className="notification-panel relative w-full max-w-[400px] overflow-hidden rounded-lg border border-slate-200 bg-white px-7 pb-9 pt-9 text-center shadow-2xl sm:px-8">
            <button type="button" aria-label={t("Close confirmation")} className="absolute right-4 top-4 rounded-md p-1 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600" onClick={() => setOptimizationConfirmation(null)}><X size={16} /></button>
            <span className="notification-icon mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-600"><WandSparkles size={24} strokeWidth={2.2} /></span>
            <div className="notification-content">
              <div className="notification-copy">
                <h2 id="optimization-confirm-title" className="text-xl font-bold tracking-tight text-slate-900">{t("Use this new schedule?")}</h2>
                <p id="optimization-confirm-message" className="mx-auto max-w-[300px] text-sm leading-6 text-slate-500">{language === "id-ID" ? `Jadwal baru memuat ${optimizationConfirmation.candidate.orderSchedules.length} pekerjaan produksi dan ${optimizationConfirmation.candidate.maintenanceSchedules.length} pekerjaan perawatan. Jadwal rencana akan diganti dan ${optimizationConfirmation.deleteCount} pekerjaan yang tidak dikunci serta tidak lagi tercantum akan dihapus. Pekerjaan terkunci dapat bergeser tetapi tetap terkunci. Pekerjaan yang sedang berjalan atau sudah selesai tidak berubah.` : `The new plan has ${optimizationConfirmation.candidate.orderSchedules.length} production jobs and ${optimizationConfirmation.candidate.maintenanceSchedules.length} maintenance jobs. It will replace planned work and remove ${optimizationConfirmation.deleteCount} unlocked jobs that are no longer included. Locked jobs may move but stay locked. Work in progress or already finished stays the same.`}</p>
              </div>
              <div className="flex justify-center gap-2">
                <button type="button" className={`${ui.btnSecondary} min-w-24 justify-center px-5 py-2.5 text-sm`} onClick={() => setOptimizationConfirmation(null)}>{t("Cancel")}</button>
                <button type="button" className={`${ui.btnPrimary} min-w-32 justify-center px-6 py-2.5 text-sm`} onClick={() => void confirmOptimization()}>{t("Apply Schedule")}</button>
              </div>
            </div>
          </section>
        </div>
      )}

      <StatsRow>
        <StatCard value={`${stats.active}/${stats.total}`} label="Active machines" />
        <StatCard value={stats.jobs} label="Scheduled jobs" />
        <StatCard value={stats.inProgress} label="In progress" />
        <StatCard value={stats.overdue} label="Running late" />
      </StatsRow>

      <ScheduleGrid
        machines={machines}
        jobs={scheduleJobs}
        maintenanceWindows={maintenanceWindows}
        weekStart={weekStart}
        weekEnd={weekEnd}
        onWeekOffsetChange={setWeekOffset}
        isLoading={isLoading}
        onSelectJob={(job) => { setSelectedMaintenanceId(null); setSelectedJobId(job.id); }}
        onSelectMaintenance={(window) => { setSelectedJobId(null); setSelectedMaintenanceId(window.id); }}
        onJobMoved={movingJob || !canUpdateSchedule ? undefined : handleJobMoved}
      />

      {(selectedJob || selectedMaintenance) && (
        <ScheduleDetailDrawer
          key={selectedJob ? `job-${selectedJob.id}` : `maintenance-${selectedMaintenance?.id}`}
          job={selectedJob ?? undefined}
          maintenance={selectedMaintenance ?? undefined}
          setupMaintenance={selectedSetupMaintenance}
          linkedCorrectiveMaintenance={selectedCorrectiveMaintenance}
          linkedJob={selectedMaintenanceJob}
          getSetupJobs={getSetupJobs}
          machine={selectedMachine}
          machines={machines}
          onSaveSetup={maintenanceAccess.update ? updateMaintenanceWindow : undefined}
          access={{ editSchedule: canUpdateSchedule, correctiveMaintenance: maintenanceAccess.create }}
          orderRef={selectedJob?.purchaseOrderNumber}
          onSave={selectedJob && (canUpdateSchedule || maintenanceAccess.create) ? async ({ isLocked, startAt, endAt, correctiveMaintenance }) => {
            if (isLocked !== selectedJob.isLocked || startAt || endAt) {
              const saved = await updateJob(selectedJob.id, {
                isLocked,
                startAt: startAt ?? selectedJob.startAt,
                endAt: endAt ?? selectedJob.endAt,
              });
              if (!saved) return false;
            }
            if (correctiveMaintenance && !await addCorrectiveMaintenance(selectedJob.id, correctiveMaintenance.reason, correctiveMaintenance.estimatedHours)) return false;
            return true;
          } : undefined}
          onClose={() => { setSelectedJobId(null); setSelectedMaintenanceId(null); }}
        />
      )}

      {moveNotice && (
        <aside aria-live="polite" className="notification-panel fixed bottom-5 right-5 z-50 w-[320px] overflow-hidden rounded-lg border border-slate-200 bg-white p-3.5 shadow-xl">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600"><Check size={16} strokeWidth={2.4} /></span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900">{t("Schedule updated")}</p>
              <p className="mt-0.5 text-xs font-semibold text-slate-600">{machines.find((machine) => machine.id === moveNotice.machineId)?.lineCode}</p>
              <p className="mt-0.5 truncate text-xs tabular-nums text-slate-500">{formatDateTime(moveNotice.startAt)} → {inputTime(new Date(moveNotice.startAt.getTime() + moveNotice.durationMs))} WIB</p>
            </div>
            <button type="button" aria-label={t("Close notification")} onClick={() => setMoveNotice(null)} className="rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"><X size={15} /></button>
          </div>
          {moveNotice.editing && (
            <div className="mt-3 grid grid-cols-2 gap-2 pl-11">
              <input aria-label={t("New start date")} type="date" value={moveNotice.editDate} onChange={(event) => setMoveNotice({ ...moveNotice, editDate: event.target.value })} className="h-9 rounded-md border border-slate-200 px-2 text-xs" />
              <input aria-label={t("New start time")} type="time" value={moveNotice.editTime} onChange={(event) => setMoveNotice({ ...moveNotice, editTime: event.target.value })} className="h-9 rounded-md border border-slate-200 px-2 text-xs" />
              {invalidEdit && <p role="alert" className="col-span-2 text-xs text-red-600">{t("Isi tanggal dan jam mulai produksi yang valid.")}</p>}
            </div>
          )}
          <div className="mt-2.5 flex gap-3 pl-11">
            <button type="button" disabled={movingJob} className="text-xs font-semibold text-slate-500 transition hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600" onClick={async () => {
              setMovingJob(true);
              if (await moveJob(moveNotice.jobId, moveNotice.previousMachineId, moveNotice.previousStart, moveNotice.previousStartsAt).finally(() => setMovingJob(false))) setMoveNotice(null);
            }}>{t("Undo")}</button>
            {moveNotice.editing ? (
              <button type="button" disabled={invalidEdit || movingJob} className="text-xs font-semibold text-brand-600 transition hover:text-brand-700 disabled:text-slate-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600" onClick={async () => {
                if (!editedStart) return;
                setMovingJob(true);
                const previousStartsAt = await moveJob(moveNotice.jobId, moveNotice.machineId, editedStart).finally(() => setMovingJob(false));
                if (!previousStartsAt) return;
                setMoveNotice({ ...moveNotice, startAt: editedStart, editing: false,
                  previousStartsAt: { ...previousStartsAt, ...moveNotice.previousStartsAt } });
              }}>{t("Save time")}</button>
            ) : (
              <button type="button" className="text-xs font-semibold text-brand-600 transition hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600" onClick={() => setMoveNotice({ ...moveNotice, editing: true })}>{t("Edit time")}</button>
            )}
          </div>
          {!moveNotice.editing && <span key={`${moveNotice.jobId}-${moveNotice.startAt.getTime()}`} aria-hidden="true" className="notification-progress absolute inset-x-0 bottom-0 h-1 bg-brand-500" />}
        </aside>
      )}

    </div>
  );
}
