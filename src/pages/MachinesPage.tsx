import { useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { api } from "../api/client";
import { useModulePermissions } from "../auth/permissions";
import { useProduction } from "../hooks/useProduction";
import { useDebouncedValue } from "../hooks/useDebouncedValue";
import { PageHeader } from "../components/PageHeader";
import { MachineForm } from "../components/MachineForm";
import { StatsRow, StatCard } from "../ui/StatCard";
import { Select } from "../ui/Select";
import { DataTable } from "../ui/DataTable";
import * as ui from "../ui/classNames";
import type { Machine, MachineDraft, WarehouseOption } from "../types";
import { getLanguage, t, useLanguage } from "../i18n";

export function MachinesPage() {
  useLanguage();
  const { create: canCreate, update: canUpdate, delete: canDelete } = useModulePermissions("machines");
  const [machinePage, setMachinePage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [machineSearch, setMachineSearch] = useState("");
  const [machineTypeFilter, setMachineTypeFilter] = useState("All");
  const [machineStatusFilter, setMachineStatusFilter] = useState("All");
  const [warehouses, setWarehouses] = useState<WarehouseOption[]>([]);
  const machineSearchQuery = useDebouncedValue(machineSearch.trim());
  const {
    machines,
    machineOptions,
    machinePagination,
    machineSummary,
    scheduleJobs,
    addMachine,
    updateMachine,
    removeMachine,
    isLoading,
  } = useProduction({
    machines: {
      page: machinePage,
      pageSize,
      search: machineSearchQuery,
      type: machineTypeFilter === "All" ? undefined : machineTypeFilter,
      isActive: machineStatusFilter === "All" ? undefined : machineStatusFilter === "Active",
    },
    machineOptions: true,
    schedules: {},
  });

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Machine | null>(null);

  const jobsByMachine = useMemo(() => {
    const map = new Map<string, number>();
    scheduleJobs.forEach((job) => map.set(job.machineId, (map.get(job.machineId) ?? 0) + 1));
    return map;
  }, [scheduleJobs]);

  const warehouseNames = useMemo(
    () => new Map(warehouses.map((warehouse) => [warehouse.code, warehouse.name])),
    [warehouses],
  );

  useEffect(() => {
    void api<WarehouseOption[]>("/machines/warehouses")
      .then(setWarehouses)
      .catch(() => setWarehouses([]));
  }, []);

  useEffect(() => {
    if (machinePagination.totalPages > 0 && machinePage > machinePagination.totalPages) setMachinePage(machinePagination.totalPages);
  }, [machinePage, machinePagination.totalPages]);

  return (
    <div className={ui.page}>
      <PageHeader
        breadcrumb={[]}
        title="Machines"
        subtitle="See which machines are available and what work is planned for them."
        actions={canCreate ? <button className={ui.btnPrimary} onClick={() => { setEditing(null); setFormOpen(true); }}><Plus size={15} /> {t("New machine")}</button> : undefined}
      />

      <StatsRow>
        <StatCard value={machineSummary.totalMachines} label="Total machines" />
        <StatCard value={machineSummary.active} label="Active" />
        <StatCard value={machineSummary.inactive} label="Inactive" />
        <StatCard value={machineSummary.scheduledJobs} label="Scheduled jobs" />
      </StatsRow>

      <div className={ui.filtersRow}>
        <input className={ui.searchInput} placeholder={t("Search machine code, name or type...")} value={machineSearch} onChange={(event) => { setMachineSearch(event.target.value); setMachinePage(1); }} />
        <Select
          value={machineTypeFilter}
          onChange={(value) => { setMachineTypeFilter(value); setMachinePage(1); }}
          buttonClassName={ui.filterSelectButton}
          options={[{ value: "All", label: "All types" }, ...[...new Set(machineOptions.map((machine) => machine.machineType))].map((type) => ({ value: type, label: type }))]}
        />
        <Select
          value={machineStatusFilter}
          onChange={(value) => { setMachineStatusFilter(value); setMachinePage(1); }}
          buttonClassName={ui.filterSelectButton}
          options={[{ value: "All", label: "All statuses" }, { value: "Active", label: "Active" }, { value: "Inactive", label: "Inactive" }]}
        />
        <span className={ui.filterSummary}>{machines.length} {t("of")} {machinePagination.totalItems.toLocaleString(getLanguage())} {t("shown")}</span>
      </div>

      <DataTable
        rows={machines}
        rowKey={(machine) => machine.id}
        columns={[
          { key: "line", header: "Machine code", cell: (machine) => machine.lineCode },
          { key: "name", header: "Name", cell: (machine) => machine.name },
          { key: "type", header: "Type", cell: (machine) => <span className={ui.badgeNeutral}>{machine.machineType}</span> },
          { key: "warehouse", header: "Plant", cell: (machine) => warehouseNames.get(machine.warehouseCode) ?? "—" },
          { key: "cavity", align: "right", header: "Cavity", cell: (machine) => machine.cavity ?? "—" },
          { key: "status", header: "Status", cell: (machine) => <span className={machine.isActive ? ui.statusFulfilled : ui.statusCancelled}>{t(machine.isActive ? "Active" : "Inactive")}</span> },
          { key: "jobs", align: "right", header: "Scheduled jobs", cell: (machine) => jobsByMachine.get(machine.id) ?? 0 },
          ...(canUpdate || canDelete ? [{
            key: "actions",
            header: "",
            className: "text-right whitespace-nowrap",
            cell: (machine: Machine) => <>
              {canUpdate && <button type="button" className={ui.btnLink} onClick={() => { setEditing(machine); setFormOpen(true); }}>{t("Edit")}</button>}
              {canDelete && !machine.hasSchedule && <button type="button" className={ui.btnLinkDanger} onClick={() => {
                if (window.confirm(getLanguage() === "id-ID" ? `Hapus mesin ${machine.lineCode}?` : `Delete machine ${machine.lineCode}?`)) void removeMachine(machine.id);
              }}>{t("Delete")}</button>}
            </>,
          }] : []),
        ]}
        pagination={{ ...machinePagination, onPageChange: setMachinePage, onPageSizeChange: (size) => { setPageSize(size); setMachinePage(1); }, label: "Machines" }}
        isLoading={isLoading}
      />

      {formOpen && (
        <MachineForm
          initial={editing}
          onSave={async (draft: MachineDraft) => {
            const saved = editing
              ? await updateMachine(editing.id, draft)
              : await addMachine(draft);
            if (!saved) return;
            setFormOpen(false);
            setEditing(null);
          }}
          onCancel={() => {
            setFormOpen(false);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}
