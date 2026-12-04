import { useEffect, useRef, useState } from "react";
import { Download, Plus, Upload } from "lucide-react";
import { api } from "../api/client";
import { useModulePermissions } from "../auth/permissions";
import { Drawer } from "../components/Drawer";
import { notify } from "../components/Notification";
import { PageHeader } from "../components/PageHeader";
import { useProduction } from "../hooks/useProduction";
import { useDebouncedValue } from "../hooks/useDebouncedValue";
import { MaintenanceType } from "../types";
import type { MaintenanceWindow } from "../types";
import { addWibDays, formatDate, toJakartaDateTime, wibDayOfWeek, wibInputDate, wibInputDateTime, wibInputTime } from "../utils/dateFormat";
import { DataTable } from "../ui/DataTable";
import { CreatableSelect, MultiSelect, Select } from "../ui/Select";
import { StatsRow, StatCard } from "../ui/StatCard";
import * as ui from "../ui/classNames";
import { t, useLanguage } from "../i18n";

interface MaintenanceReason {
  id: number;
  maintenanceType: MaintenanceType;
  reason: string;
  duration: number;
  durationUnit: "Hours" | "Days";
}

type ScheduleType = "one-time" | "recurring";
type RepeatType = "weekly" | "monthly";
type DurationUnit = "hours" | "days";

const WEEKDAYS = [
  { label: "Mon", value: 1 },
  { label: "Tue", value: 2 },
  { label: "Wed", value: 3 },
  { label: "Thu", value: 4 },
  { label: "Fri", value: 5 },
  { label: "Sat", value: 6 },
  { label: "Sun", value: 0 },
];

const scheduleTypeButtonClass = "rounded px-3 py-1.5 text-xs font-semibold transition-colors";

const isMaintenanceInProgress = (window: MaintenanceWindow, now = Date.now()) =>
  Date.parse(window.startAt) <= now && now < Date.parse(window.endAt);

const canEditMaintenance = (window: MaintenanceWindow) => {
  const now = Date.now();
  const start = Date.parse(window.startAt);
  return !isMaintenanceInProgress(window, now) &&
    (window.scheduleType === "Recurring" || now < start);
};

interface DrawerProps {
  open: boolean;
  editingMaintenance: MaintenanceWindow | null;
  machineOptions: Array<{ id: string; lineCode: string; name: string; machineType: string }>;
  visibleReasons: MaintenanceReason[];
  mwMachineIds: string[];
  mwScheduleType: ScheduleType;
  mwRepeats: RepeatType;
  mwWeekdays: number[];
  mwDay: number;
  mwAt: string;
  mwDuration: number;
  mwDurationUnit: DurationUnit;
  mwStartsOn: string;
  mwType: MaintenanceType;
  mwReason: string;
  mwError: string | null;
  onClose: () => void;
  onSave: () => void;
  onMachineChange: (values: string[]) => void;
  onScheduleTypeChange: (value: ScheduleType) => void;
  onRepeatsChange: (value: RepeatType) => void;
  onWeekdayToggle: (day: number) => void;
  onDayChange: (value: number) => void;
  onAtChange: (value: string) => void;
  onDurationChange: (value: number) => void;
  onDurationUnitChange: (value: DurationUnit) => void;
  onStartsOnChange: (value: string) => void;
  onTypeChange: (value: MaintenanceType) => void;
  onReasonChange: (value: string) => void;
}

function MaintenanceScheduleDrawer({
  open,
  editingMaintenance,
  machineOptions,
  visibleReasons,
  mwMachineIds,
  mwScheduleType,
  mwRepeats,
  mwWeekdays,
  mwDay,
  mwAt,
  mwDuration,
  mwDurationUnit,
  mwStartsOn,
  mwType,
  mwReason,
  mwError,
  onClose,
  onSave,
  onMachineChange,
  onScheduleTypeChange,
  onRepeatsChange,
  onWeekdayToggle,
  onDayChange,
  onAtChange,
  onDurationChange,
  onDurationUnitChange,
  onStartsOnChange,
  onTypeChange,
  onReasonChange,
}: DrawerProps) {
  useLanguage();
  return (
    <Drawer
      open={open}
      title={t(editingMaintenance ? "Update Schedule" : "Add Schedule")}
      subtitle={t("Set aside time when a machine cannot run. Unexpected stops are recorded from Schedule.")}
      onClose={onClose}
      ariaLabel={t("Maintenance schedule")}
    >
          <div className="flex justify-start">
            <div className={ui.segmentedWrap}>
              <button type="button" onClick={() => onScheduleTypeChange("one-time")} className={`${scheduleTypeButtonClass} ${mwScheduleType === "one-time" ? ui.segmentedBtnActive : ui.segmentedBtn}`}>{t("One time")}</button>
              <button type="button" onClick={() => onScheduleTypeChange("recurring")} className={`${scheduleTypeButtonClass} ${mwScheduleType === "recurring" ? ui.segmentedBtnActive : ui.segmentedBtn}`}>{t("Recurring")}</button>
            </div>
          </div>

          <label className={ui.label}>{t("Machine")}
            {editingMaintenance ? (
              <Select value={mwMachineIds[0] ?? ""} onChange={(value) => onMachineChange([value])} options={machineOptions.map((machine) => ({ value: machine.id, label: `${machine.lineCode} — ${machine.name} ${machine.machineType}` }))} />
            ) : (
              <MultiSelect values={mwMachineIds} onChange={onMachineChange} options={machineOptions.map((machine) => ({ value: machine.id, label: `${machine.lineCode} — ${machine.name} ${machine.machineType}` }))} />
            )}
          </label>

          <div className="grid gap-4 md:grid-cols-2">
            <label className={ui.label}>{t("Type")}
              <Select
                value={mwType}
                onChange={(value) => onTypeChange(value as MaintenanceType)}
                options={[
                  { value: MaintenanceType.Preventive, label: t("Preventive Maintenance") },
                  { value: MaintenanceType.Corrective, label: t("Corrective Maintenance") },
                  { value: MaintenanceType.Trial, label: t("Trial") },
                ]}
              />
            </label>
            <label className={ui.label}>{t("Reason")}
              <CreatableSelect value={mwReason} onChange={onReasonChange} options={visibleReasons.map((item) => item.reason)} />
            </label>
          </div>

          <div className={ui.label}>{t("Duration")}
            <div className="grid grid-cols-2 gap-2">
              <input className={ui.input} type="number" min="1" step="1" value={mwDuration} onChange={(event) => onDurationChange(Number(event.target.value))} placeholder={t("e.g. 2")} />
              <Select value={mwDurationUnit} onChange={(value) => onDurationUnitChange(value as DurationUnit)} options={[{ value: "hours", label: t("Hours") }, { value: "days", label: t("Days") }]} />
            </div>
            <span className="font-normal text-slate-400">{t("End is calculated from start + duration.")}</span>
          </div>

          {mwScheduleType === "recurring" ? (
            <>
              <div className="grid gap-4 md:grid-cols-2">
                <label className={ui.label}>{t("At")}
                  <input className={ui.input} type="time" value={mwAt} onChange={(event) => onAtChange(event.target.value)} />
                </label>
                <label className={ui.label}>{t("Repeats")}
                  <Select value={mwRepeats} onChange={(value) => onRepeatsChange(value as RepeatType)} options={[{ value: "weekly", label: t("Weekly") }, { value: "monthly", label: t("Monthly") }]} />
                </label>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <label className={ui.label}>{t("Starts on")}
                  <input className={ui.input} type="date" value={mwStartsOn} onChange={(event) => onStartsOnChange(event.target.value)} />
                </label>
                <div className={ui.label}>{t("On")}
                  {mwRepeats === "monthly" ? (
                    <input className={ui.input} type="number" min="1" max="28" step="1" inputMode="numeric" value={mwDay} onChange={(event) => onDayChange(Number(event.target.value))} placeholder={t("e.g. 15")} />
                  ) : (
                    <div className="flex min-h-8 flex-wrap items-center gap-1">
                      {WEEKDAYS.map((day) => <button key={day.value} type="button" aria-pressed={mwWeekdays.includes(day.value)} onClick={() => onWeekdayToggle(day.value)} className={`h-7 min-w-7 rounded-full px-2 text-xs font-semibold transition ${mwWeekdays.includes(day.value) ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>{day.label}</button>)}
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              <label className={ui.label}>{t("Starts on")}
                <input className={ui.input} type="date" value={mwStartsOn} onChange={(event) => onStartsOnChange(event.target.value)} />
              </label>
              <label className={ui.label}>{t("At")}
                <input className={ui.input} type="time" value={mwAt} onChange={(event) => onAtChange(event.target.value)} />
              </label>
            </div>
          )}

          {mwError && <div className={ui.bannerError}>{mwError}</div>}

          <div className="flex justify-end gap-2">
            <button type="button" className={ui.btnSecondary} onClick={onClose}>{t("Back")}</button>
            <button type="button" className={ui.btnPrimary} onClick={onSave}>{t(editingMaintenance ? "Update Schedule" : "Add Schedule")}</button>
          </div>
    </Drawer>
  );
}

export function MaintenancePage() {
  const language = useLanguage();
  const { create: canCreate, update: canUpdate, delete: canDelete } = useModulePermissions("maintenance");
  const [maintenancePage, setMaintenancePage] = useState(1);
  const [maintenanceSearch, setMaintenanceSearch] = useState("");
  const [maintenanceMachineFilter, setMaintenanceMachineFilter] = useState("All");
  const [maintenanceTypeFilter, setMaintenanceTypeFilter] = useState("All");
  const [maintenanceScheduleFilter, setMaintenanceScheduleFilter] = useState("All");
  const maintenanceSearchQuery = useDebouncedValue(maintenanceSearch.trim());
  const {
    machineOptions,
    maintenanceWindows,
    maintenancePagination,
    maintenanceSummary,
    addMaintenanceWindows,
    updateMaintenanceWindow,
    removeMaintenanceWindow,
    isLoading,
    refreshMaintenance,
  } = useProduction({
    machineOptions: true,
    maintenance: {
      excludeSetup: true,
      page: maintenancePage,
      pageSize: 15,
      search: maintenanceSearchQuery,
      machineId: maintenanceMachineFilter === "All" ? undefined : maintenanceMachineFilter,
      type: maintenanceTypeFilter === "All" ? undefined : maintenanceTypeFilter,
      scheduleType: maintenanceScheduleFilter === "All" ? undefined : maintenanceScheduleFilter,
    },
  });

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingMaintenance, setEditingMaintenance] = useState<MaintenanceWindow | null>(null);
  const [mwMachineIds, setMwMachineIds] = useState<string[]>([]);
  const [mwScheduleType, setMwScheduleType] = useState<ScheduleType>("recurring");
  const [mwRepeats, setMwRepeats] = useState<RepeatType>("monthly");
  const [mwWeekdays, setMwWeekdays] = useState([2]);
  const [mwDay, setMwDay] = useState(1);
  const [mwAt, setMwAt] = useState("09:00");
  const [mwDuration, setMwDuration] = useState(6);
  const [mwDurationUnit, setMwDurationUnit] = useState<DurationUnit>("hours");
  const [mwStartsOn, setMwStartsOn] = useState(wibInputDate());
  const [mwType, setMwType] = useState<MaintenanceType>(MaintenanceType.Preventive);
  const [mwReason, setMwReason] = useState("");
  const [maintenanceReasons, setMaintenanceReasons] = useState<MaintenanceReason[]>([]);
  const [mwError, setMwError] = useState<string | null>(null);
  const importInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void api<MaintenanceReason[]>("/maintenance-reasons").then(setMaintenanceReasons).catch(() => setMaintenanceReasons([]));
  }, []);

  const visibleReasons = maintenanceReasons.filter((item) => item.maintenanceType === mwType);

  useEffect(() => {
    if (editingMaintenance && editingMaintenance.type === mwType) return;
    if (!visibleReasons.some((item) => item.reason === mwReason)) setMwReason(visibleReasons[0]?.reason ?? "");
  }, [mwType, maintenanceReasons, editingMaintenance]);

  useEffect(() => {
    if (editingMaintenance?.type === mwType && editingMaintenance.reason === mwReason) return;
    const selected = maintenanceReasons.find((item) => item.maintenanceType === mwType && item.reason === mwReason);
    if (selected) {
      setMwDuration(selected.duration);
      setMwDurationUnit(selected.durationUnit.toLowerCase() as DurationUnit);
    }
  }, [maintenanceReasons, mwReason, mwType, editingMaintenance]);

  useEffect(() => {
    if (maintenancePagination.totalPages > 0 && maintenancePage > maintenancePagination.totalPages) setMaintenancePage(maintenancePagination.totalPages);
  }, [maintenancePage, maintenancePagination.totalPages]);

  const machineLabel = (id: string) => {
    const machine = machineOptions.find((row) => row.id === id);
    return machine?.lineCode ?? "—";
  };

  const resetForm = () => {
    setEditingMaintenance(null);
    setMwMachineIds([]);
    setMwScheduleType("recurring");
    setMwRepeats("monthly");
    setMwWeekdays([2]);
    setMwDay(1);
    setMwAt("09:00");
    setMwDuration(6);
    setMwDurationUnit("hours");
    setMwStartsOn(wibInputDate());
    setMwType(MaintenanceType.Preventive);
    setMwReason("");
    setMwError(null);
  };

  const openAddDrawer = () => {
    resetForm();
    setDrawerOpen(true);
  };

  const closeDrawer = () => {
    setDrawerOpen(false);
    setEditingMaintenance(null);
    setMwError(null);
  };

  const openEditMaintenance = (window: MaintenanceWindow) => {
    if (!canEditMaintenance(window)) return;
    const start = new Date(window.startAt);
    const durationHours = (new Date(window.endAt).getTime() - start.getTime()) / 3_600_000;
    const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    setEditingMaintenance(window);
    setMwMachineIds([window.machineId]);
    setMwScheduleType(window.scheduleType === "Recurring" ? "recurring" : "one-time");
    setMwRepeats(window.repeatType === "Weekly" ? "weekly" : "monthly");
    setMwWeekdays(window.repeatValue?.split(",").map((day) => weekdays.indexOf(day.trim())).filter((day) => day >= 0) ?? []);
    setMwDay(Number(window.repeatValue) || Number(wibInputDate(start).slice(8, 10)));
    setMwAt(wibInputTime(start));
    setMwStartsOn(wibInputDate(start));
    setMwDuration(durationHours % 24 === 0 ? durationHours / 24 : durationHours);
    setMwDurationUnit(durationHours % 24 === 0 ? "days" : "hours");
    setMwType(window.type);
    setMwReason(window.reason ?? "");
    setMwError(null);
    setDrawerOpen(true);
  };

  const handleSaveWindow = async () => {
    if (editingMaintenance && !canEditMaintenance(editingMaintenance)) {
      setMwError(Date.parse(editingMaintenance.endAt) <= Date.now()
        ? "Jadwal sekali jalan yang sudah selesai tidak dapat diedit."
        : "Maintenance sedang berjalan. Tunggu jadwal selesai sebelum mengeditnya.");
      return;
    }
    if (mwMachineIds.length === 0 || !mwStartsOn || mwDuration < 1 || (mwScheduleType === "recurring" && ((mwRepeats === "monthly" && (mwDay < 1 || mwDay > 28)) || (mwRepeats === "weekly" && mwWeekdays.length === 0)))) {
      setMwError(mwMachineIds.length === 0 ? "Pilih minimal satu mesin." : "Lengkapi jadwal dan pilih tanggal bulanan antara 1 sampai 28.");
      return;
    }

    let startsAt = new Date(wibInputDateTime(mwStartsOn, mwAt));

    if (mwScheduleType === "recurring" && mwRepeats === "monthly") {
      const [year, month, day] = mwStartsOn.split("-").map(Number);
      const monthIndex = month - 1 + (mwDay < day ? 1 : 0);
      const targetYear = year + Math.floor(monthIndex / 12);
      const targetMonth = monthIndex % 12;
      const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
      const date = `${targetYear}-${String(targetMonth + 1).padStart(2, "0")}-${String(Math.min(mwDay, lastDay)).padStart(2, "0")}`;
      startsAt = new Date(wibInputDateTime(date, mwAt));
    }

    if (mwScheduleType === "recurring" && mwRepeats === "weekly") {
      const currentDay = wibDayOfWeek(startsAt);
      const offset = Math.min(...mwWeekdays.map((day) => (day - currentDay + 7) % 7));
      startsAt = addWibDays(startsAt, offset);
    }

    const endsAt = new Date(startsAt.getTime() + mwDuration * (mwDurationUnit === "days" ? 86_400_000 : 3_600_000));
    setMwError(null);
    const draft = {
      affectedScheduleId: editingMaintenance?.affectedScheduleId,
      setupPercentage: mwType === MaintenanceType.Setup ? editingMaintenance?.setupPercentage : undefined,
      startAt: toJakartaDateTime(startsAt),
      endAt: toJakartaDateTime(endsAt),
      type: mwType,
      reason: mwReason || undefined,
      scheduleType: mwScheduleType === "recurring" ? "Recurring" : "One Time",
      repeatType: mwScheduleType === "recurring" ? (mwRepeats === "weekly" ? "Weekly" : "Monthly") : undefined,
      repeatValue: mwScheduleType === "recurring" ? (mwRepeats === "weekly" ? mwWeekdays.map((day) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][day]).join(", ") : String(mwDay)) : undefined,
    } as const;

    const saved = editingMaintenance
      ? await updateMaintenanceWindow(editingMaintenance.id, { ...draft, machineId: mwMachineIds[0] })
      : await addMaintenanceWindows(mwMachineIds, draft);

    if (saved) closeDrawer();
  };

  return (
    <div className={ui.page}>
      <PageHeader
        breadcrumb={[]}
        title="Maintenance"
        subtitle="See and plan times when machines cannot run production."
        actions={canCreate ? (
          <>
            <input ref={importInput} className="hidden" type="file" accept=".xlsx" onChange={async (event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              const form = new FormData();
              form.append("file", file);
              try {
                const result = await api<{ imported: number; errors: string[] }>("/maintenance-windows/import", { method: "POST", body: form });
                await refreshMaintenance();
                notify(
                  result.errors.length ? "warning" : "success",
                  result.errors.length ? `Sebagian baris belum berhasil diimport\n\n${result.imported} jadwal tersimpan; ${result.errors.length} baris gagal.\n\n${result.errors.join("\n")}\n\nPerbaiki dan import ulang hanya baris yang gagal agar tidak terduplikasi.` : `${result.imported} maintenance schedules imported successfully.`,
                );
              } catch (cause) {
                notify("error", cause instanceof Error ? cause.message : "Import belum selesai\n\nPeriksa template Excel dan muat ulang daftar. Sebagian baris mungkin sudah tersimpan; ulangi hanya baris yang gagal.");
              }
              event.target.value = "";
            }} />
            <button className={ui.btnSecondary} type="button" onClick={() => importInput.current?.click()}><Upload size={15} /><span className="sm:hidden">Import</span><span className="hidden sm:inline">Import xlsx</span></button>
            <a className={ui.btnSecondary} href="/maintenance-schedule-template.xlsx" download><Download size={15} /><span className="sm:hidden">Template</span><span className="hidden sm:inline">{t("Download Format")}</span></a>
            <button className={ui.btnPrimary} type="button" onClick={openAddDrawer}><Plus size={15} /> {t("Add Schedule")}</button>
          </>
        ) : undefined}
      />

      <StatsRow>
        <StatCard value={maintenanceSummary.totalWindows} label="Maintenance schedules" />
        <StatCard value={maintenanceSummary.recurring} label="Recurring" />
        <StatCard value={maintenanceSummary.oneTime} label="One time" />
        <StatCard value={maintenanceSummary.machines} label="Machines" />
      </StatsRow>

      <div className={ui.filtersRow}>
        <input className={ui.searchInput} placeholder={t("Search machine, type or reason...")} value={maintenanceSearch} onChange={(event) => { setMaintenanceSearch(event.target.value); setMaintenancePage(1); }} />
        <Select
          value={maintenanceMachineFilter}
          onChange={(value) => { setMaintenanceMachineFilter(value); setMaintenancePage(1); }}
          buttonClassName={ui.filterSelectButton}
          className="col-span-2 sm:col-span-1"
          options={[{ value: "All", label: "All machines" }, ...machineOptions.map((machine) => ({ value: machine.id, label: `${machine.lineCode} — ${machine.name} ${machine.machineType}` }))]}
        />
        <Select
          value={maintenanceTypeFilter}
          onChange={(value) => { setMaintenanceTypeFilter(value); setMaintenancePage(1); }}
          buttonClassName={ui.filterSelectButton}
          options={[
            { value: "All", label: "All types" },
            { value: MaintenanceType.Preventive, label: "Preventive Maintenance" },
            { value: MaintenanceType.Corrective, label: "Corrective Maintenance" },
            { value: MaintenanceType.Trial, label: "Trial" },
          ]}
        />
        <Select
          value={maintenanceScheduleFilter}
          onChange={(value) => { setMaintenanceScheduleFilter(value); setMaintenancePage(1); }}
          buttonClassName={ui.filterSelectButton}
          options={[{ value: "All", label: "All patterns" }, { value: "One Time", label: "One time" }, { value: "Recurring", label: "Recurring" }]}
        />
        <span className={ui.filterSummary}>{maintenanceWindows.length} {t("of")} {maintenancePagination.totalItems.toLocaleString(language)} {t("shown")}</span>
      </div>

      <DataTable
        rows={maintenanceWindows}
        rowKey={(window) => window.id}
        emptyText="No maintenance scheduled."
        columns={[
          { key: "machine", header: "Machine code", cell: (window) => machineLabel(window.machineId) },
          { key: "type", header: "Type", cell: (window) => <span className={ui.badgeNeutral}>{t(window.type.replace(" Maintenance", ""))}</span> },
          { key: "pattern", header: "Repeats", cell: (window) => window.scheduleType === "Recurring" ? language === "id-ID" ? `Setiap ${window.repeatType === "Monthly" ? `bulan, tanggal ${window.repeatValue}` : `minggu, ${window.repeatValue}`} · ${wibInputTime(window.startAt)}-${wibInputTime(window.endAt)}` : `Every ${window.repeatType === "Monthly" ? `month, day ${window.repeatValue}` : `week, ${window.repeatValue}`} · ${wibInputTime(window.startAt)}-${wibInputTime(window.endAt)}` : t("One time") },
          { key: "next", header: "Date", cell: (window) => formatDate(window.startAt) },
          { key: "reason", header: "Reason", cell: (window) => window.reason ?? "—" },
          ...(canUpdate || canDelete ? [{ key: "actions", header: "", className: "text-right whitespace-nowrap", cell: (window: MaintenanceWindow) => isMaintenanceInProgress(window) ? null : <>{canUpdate && <button className={`${ui.btnLink} disabled:cursor-not-allowed disabled:opacity-40`} disabled={!canEditMaintenance(window)} title={!canEditMaintenance(window) ? t("Jadwal sekali jalan yang sudah lewat tidak dapat diedit") : undefined} onClick={() => openEditMaintenance(window)}>{t("Edit")}</button>}{canDelete && <button className={ui.btnLinkDanger} onClick={() => removeMaintenanceWindow(window.id)}>{t("Remove")}</button>}</> }] : []),
        ]}
        pagination={{ ...maintenancePagination, onPageChange: setMaintenancePage, label: "Maintenance" }}
        isLoading={isLoading}
      />

      <MaintenanceScheduleDrawer
        open={drawerOpen}
        editingMaintenance={editingMaintenance}
        machineOptions={machineOptions}
        visibleReasons={visibleReasons}
        mwMachineIds={mwMachineIds}
        mwScheduleType={mwScheduleType}
        mwRepeats={mwRepeats}
        mwWeekdays={mwWeekdays}
        mwDay={mwDay}
        mwAt={mwAt}
        mwDuration={mwDuration}
        mwDurationUnit={mwDurationUnit}
        mwStartsOn={mwStartsOn}
        mwType={mwType}
        mwReason={mwReason}
        mwError={mwError}
        onClose={closeDrawer}
        onSave={handleSaveWindow}
        onMachineChange={setMwMachineIds}
        onScheduleTypeChange={setMwScheduleType}
        onRepeatsChange={setMwRepeats}
        onWeekdayToggle={(day) => setMwWeekdays((values) => values.includes(day) ? values.filter((value) => value !== day) : [...values, day])}
        onDayChange={setMwDay}
        onAtChange={setMwAt}
        onDurationChange={setMwDuration}
        onDurationUnitChange={setMwDurationUnit}
        onStartsOnChange={setMwStartsOn}
        onTypeChange={setMwType}
        onReasonChange={setMwReason}
      />
    </div>
  );
}

