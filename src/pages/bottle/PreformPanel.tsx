import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { api } from "../../api/client";
import { useModulePermissions } from "../../auth/permissions";
import { notify } from "../../components/Notification";
import { PageHeader } from "../../components/PageHeader";
import { PreformForm } from "../../components/PreformForm";
import { useWarehouses } from "../../hooks/useWarehouses";
import type { Preform, PreformDraft } from "../../types";
import { DataTable } from "../../ui/DataTable";
import { StatCard, StatsRow } from "../../ui/StatCard";
import { Select } from "../../ui/Select";
import * as ui from "../../ui/classNames";
import { t, useLanguage } from "../../i18n";

export function PreformPanel({ navigation }: { navigation?: ReactNode }) {
  useLanguage();
  const { create: canCreate, update: canUpdate, delete: canDelete } = useModulePermissions("bottle");
  const warehouses = useWarehouses();
  const [rows, setRows] = useState<Preform[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [plantFilter, setPlantFilter] = useState("");
  const [availabilityFilter, setAvailabilityFilter] = useState("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Preform | null>(null);

  const load = useCallback(async () => {
    try {
      setRows(await api<Preform[]>("/preforms"));
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Preform could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const query = search.trim().toLowerCase();
  const filtered = rows.filter((row) =>
    (!query || `${row.code} ${row.name} ${row.location}`.toLowerCase().includes(query)) &&
    (!plantFilter || row.warehouseCode === plantFilter) &&
    (availabilityFilter === "all" || (availabilityFilter === "available" ? row.available > 0 : row.available <= 0)));
  const totalStock = rows.reduce((total, row) => total + row.qty, 0);
  const totalDamaged = rows.reduce((total, row) => total + row.damagedQty, 0);
  const totalInUse = rows.reduce((total, row) => total + row.inUse, 0);
  const totalAvailable = rows.reduce((total, row) => total + row.available, 0);

  const save = async (draft: PreformDraft) => {
    await api<Preform>(editing ? `/preforms/${editing.id}` : "/preforms", {
      method: "POST",
      body: JSON.stringify(draft),
    });
    notify("success", editing ? "Preform updated." : "Preform added.");
    setFormOpen(false);
    setEditing(null);
    await load();
  };

  const remove = async (row: Preform) => {
    if (!window.confirm(`Delete ${row.code} at ${row.location}?`)) return;

    try {
      await api<void>(`/preforms/${row.id}`, { method: "DELETE" });
      setRows((current) => current.filter((item) => item.id !== row.id));
      notify("success", "Preform deleted.");
    } catch (cause) {
      notify("error", cause instanceof Error ? cause.message : "Preform belum dapat dihapus.");
    }
  };

  return (
    <div className={ui.page}>
      <PageHeader
        breadcrumb={[]}
        title="ISBM setup"
        subtitle="See how many preforms are in stock, in use, damaged, or available."
        actions={canCreate ? (
          <button type="button" className={ui.btnPrimary} onClick={() => { setEditing(null); setFormOpen(true); }}>
            <Plus size={15} /> {t("New preform")}
          </button>
        ) : undefined}
      />

      <StatsRow>
        <StatCard value={rows.length} label="Preform types" />
        <StatCard value={totalStock} label="Total stock" />
        <StatCard value={totalDamaged} label="Damaged" />
        <StatCard value={totalInUse} label="In use" />
        <StatCard value={totalAvailable} label="Available" />
      </StatsRow>
      {navigation}

      <div className={ui.filtersRow}>
        <input
          className={ui.searchInput}
          aria-label={t("Search preform")}
          placeholder={t("Search preform or plant...")}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <Select ariaLabel="Filter preforms by plant" value={plantFilter} onChange={setPlantFilter} buttonClassName={ui.filterSelectButton} options={[{ value: "", label: "All plants" }, ...warehouses.map((warehouse) => ({ value: warehouse.code, label: warehouse.name }))]} />
        <Select ariaLabel="Filter preforms by availability" value={availabilityFilter} onChange={setAvailabilityFilter} buttonClassName={ui.filterSelectButton} options={[{ value: "all", label: "All availability" }, { value: "available", label: "Available" }, { value: "unavailable", label: "Unavailable" }]} />
        <span className={ui.filterSummary}>{filtered.length} {t("of")} {rows.length} {t("shown")}</span>
      </div>

      {error && <div role="alert" className={`${ui.bannerError} mb-4`}>{error}</div>}

      <DataTable
        rows={filtered}
        rowKey={(row) => row.id}
        emptyText="No preform found."
        isLoading={loading}
        columns={[
          { key: "preform", header: "Preform", cell: (row) => <span className="font-semibold text-slate-800">{row.code}</span> },
          { key: "location", header: "Plant", cell: (row) => row.location },
          { key: "stock", header: "Stock", cell: (row) => row.qty },
          { key: "damaged", header: "Damaged", cell: (row) => row.damagedQty },
          { key: "in-use", header: "In use", cell: (row) => row.inUse },
          { key: "available", header: "Available", cell: (row) => <span className={row.available > 0 ? ui.statusFulfilled : ui.statusCancelled}>{row.available}</span> },
          ...(canUpdate || canDelete ? [{
            key: "actions",
            header: "",
            className: "whitespace-nowrap text-right",
            cell: (row: Preform) => (
              <>
                {canUpdate && <button type="button" className={ui.btnLink} onClick={() => { setEditing(row); setFormOpen(true); }}>{t("Edit")}</button>}
                {canDelete && <button type="button" className={ui.btnLinkDanger} onClick={() => void remove(row)}>{t("Delete")}</button>}
              </>
            ),
          }] : []),
        ]}
      />

      {formOpen && (
        <PreformForm
          initial={editing}
          warehouseOptions={warehouses}
          onSave={save}
          onCancel={() => { setFormOpen(false); setEditing(null); }}
        />
      )}
    </div>
  );
}
