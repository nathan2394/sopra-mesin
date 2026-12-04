import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { api } from "../../api/client";
import { useModulePermissions } from "../../auth/permissions";
import { notify } from "../../components/Notification";
import { PageHeader } from "../../components/PageHeader";
import { PreformSetForm } from "../../components/PreformSetForm";
import type { PreformSet, PreformSetDraft } from "../../types";
import { DataTable } from "../../ui/DataTable";
import { StatCard, StatsRow } from "../../ui/StatCard";
import { Select } from "../../ui/Select";
import * as ui from "../../ui/classNames";
import { t, useLanguage } from "../../i18n";

export function PreformSetPanel({ navigation }: { navigation?: ReactNode }) {
  useLanguage();
  const { create: canCreate, update: canUpdate, delete: canDelete } = useModulePermissions("bottle");
  const [rows, setRows] = useState<PreformSet[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [machineFilter, setMachineFilter] = useState("");
  const [stockFilter, setStockFilter] = useState("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<PreformSet | null>(null);

  const load = useCallback(async () => {
    try {
      setRows(await api<PreformSet[]>("/preform-sets"));
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Preform set could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const query = search.trim().toLowerCase();
  const filtered = rows.filter((row) =>
    (!query || `${row.name} ${row.machine} ${row.preformCode} ${row.neckCode}`.toLowerCase().includes(query)) &&
    (!machineFilter || row.machine === machineFilter) &&
    (stockFilter === "all" || (stockFilter === "enough" ? row.isNeckEnough : !row.isNeckEnough)));
  const short = rows.filter((row) => !row.isNeckEnough).length;

  const save = async (draft: PreformSetDraft) => {
    await api<PreformSet>(editing ? `/preform-sets/${editing.id}` : "/preform-sets", {
      method: "POST",
      body: JSON.stringify(draft),
    });
    notify("success", editing ? "Preform set updated." : "Preform set added.");
    setFormOpen(false);
    setEditing(null);
    await load();
  };

  const remove = async (row: PreformSet) => {
    if (!window.confirm(`Delete ${row.name} (${row.machine})?`)) return;

    try {
      await api<void>(`/preform-sets/${row.id}`, { method: "DELETE" });
      setRows((current) => current.filter((item) => item.id !== row.id));
      notify("success", "Preform set deleted.");
    } catch (cause) {
      notify("error", cause instanceof Error ? cause.message : "Preform set belum dapat dihapus.");
    }
  };

  return (
    <div className={ui.page}>
      <PageHeader
        breadcrumb={[]}
        title="ISBM setup"
        subtitle="See which preform, neck, and hot runner are used together."
        actions={canCreate ? (
          <button type="button" className={ui.btnPrimary} onClick={() => { setEditing(null); setFormOpen(true); }}>
            <Plus size={15} /> {t("New preform set")}
          </button>
        ) : undefined}
      />

      <StatsRow>
        <StatCard value={rows.length} label="Preform sets" />
        <StatCard value={short} label="Not enough neck parts" />
      </StatsRow>
      {navigation}

      <div className={ui.filtersRow}>
        <input
          className={ui.searchInput}
          aria-label={t("Search preform set")}
          placeholder={t("Search set or machine...")}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <Select ariaLabel="Filter preform sets by machine" value={machineFilter} onChange={setMachineFilter} buttonClassName={ui.filterSelectButton} options={[{ value: "", label: "All machines" }, ...[...new Set(rows.map((row) => row.machine))].sort().map((machine) => ({ value: machine, label: machine }))]} />
        <Select ariaLabel="Filter preform sets by neck stock" value={stockFilter} onChange={setStockFilter} buttonClassName={ui.filterSelectButton} options={[{ value: "all", label: "All neck stock" }, { value: "enough", label: "Enough neck stock" }, { value: "short", label: "Short on neck stock" }]} />
        <span className={ui.filterSummary}>{filtered.length} {t("of")} {rows.length} {t("shown")}</span>
      </div>

      {error && <div role="alert" className={`${ui.bannerError} mb-4`}>{error}</div>}

      <DataTable
        rows={filtered}
        rowKey={(row) => row.id}
        emptyText="No preform set found."
        isLoading={loading}
        columns={[
          { key: "name", header: "Name", cell: (row) => <span className="font-semibold text-slate-800">{row.name}</span> },
          { key: "machine", header: "Machine", cell: (row) => row.machine },
          { key: "hot-runner", header: "Hot runner", cell: (row) => `C${row.cavity}` },
          { key: "station", header: "Station", cell: (row) => row.station },
          { key: "needed", header: "Neck needed", cell: (row) => <span className="font-semibold text-slate-800">{row.neckNeeded}</span> },
          { key: "stock", header: "Neck usable", cell: (row) => row.neckUsable },
          {
            key: "status",
            header: "Status",
            cell: (row) => <span className={row.isNeckEnough ? ui.statusFulfilled : ui.statusCancelled}>{t(row.isNeckEnough ? "Enough" : "Short")}</span>,
          },
          ...(canUpdate || canDelete ? [{
            key: "actions",
            header: "",
            className: "whitespace-nowrap text-right",
            cell: (row: PreformSet) => (
              <>
                {canUpdate && <button type="button" className={ui.btnLink} onClick={() => { setEditing(row); setFormOpen(true); }}>{t("Edit")}</button>}
                {canDelete && <button type="button" className={ui.btnLinkDanger} onClick={() => void remove(row)}>{t("Delete")}</button>}
              </>
            ),
          }] : []),
        ]}
      />

      {formOpen && (
        <PreformSetForm
          initial={editing}
          onSave={save}
          onCancel={() => { setFormOpen(false); setEditing(null); }}
        />
      )}
    </div>
  );
}
