import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from "@headlessui/react";
import { Check, Copy, Download, ExternalLink, Monitor, Plus, QrCode, X } from "lucide-react";
import { api } from "../api/client";
import { Drawer } from "../components/Drawer";
import { notify } from "../components/Notification";
import { PageHeader } from "../components/PageHeader";
import type { MonitorCatalog, MonitorDisplay, MonitorDisplayUpsert, MonitorTheme } from "../dashboard/types";
import { t, useLanguage } from "../i18n";
import { DataTable } from "../ui/DataTable";
import { Select } from "../ui/Select";
import * as ui from "../ui/classNames";
import { generateQrSvg } from "../utils/qrCode";

export function MonitorDisplaysPage() {
  useLanguage();
  const [catalog, setCatalog] = useState<MonitorCatalog>({ dashboards: [], plants: ["ALL"] });
  const [rows, setRows] = useState<MonitorDisplay[]>([]);
  const [loading, setLoading] = useState(true);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<MonitorDisplay | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [dashboardKey, setDashboardKey] = useState("command-center");
  const [plant, setPlant] = useState("ALL");
  const [theme, setTheme] = useState<MonitorTheme>("dark");
  const [isActive, setIsActive] = useState(true);

  const [shareDisplay, setShareDisplay] = useState<MonitorDisplay | null>(null);
  const [copied, setCopied] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cat, list] = await Promise.all([
        api<MonitorCatalog>("/monitor-displays/catalog"),
        api<MonitorDisplay[]>("/monitor-displays"),
      ]);
      setCatalog(cat);
      setRows(list);
    } catch (cause) {
      notify("error", cause instanceof Error ? cause.message : t("Failed to load monitor displays."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const dashboardLabels = useMemo(
    () => new Map(catalog.dashboards.map((d) => [d.key, d.label])),
    [catalog.dashboards],
  );

  const openCreate = () => {
    setEditing(null);
    setName("");
    setDashboardKey(catalog.dashboards[0]?.key ?? "command-center");
    setPlant(catalog.plants[0] ?? "ALL");
    setTheme("dark");
    setIsActive(true);
    setDrawerOpen(true);
  };

  const openEdit = (row: MonitorDisplay) => {
    setEditing(row);
    setName(row.name);
    setDashboardKey(row.dashboardKey);
    setPlant(row.plant);
    setTheme(row.theme);
    setIsActive(row.isActive);
    setDrawerOpen(true);
  };

  const submitForm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    const body: MonitorDisplayUpsert = {
      name: name.trim() || undefined,
      dashboardKey,
      plant,
      theme,
      isActive,
    };

    try {
      const saved = editing
        ? await api<MonitorDisplay>(`/monitor-displays/${editing.id}`, {
            method: "POST",
            body: JSON.stringify(body),
          })
        : await api<MonitorDisplay>("/monitor-displays", {
            method: "POST",
            body: JSON.stringify(body),
          });
      setDrawerOpen(false);
      await loadAll();
      notify("success", editing ? t("Monitor display updated.") : t("Monitor display created."));
      if (!editing) {
        setCopied(false);
        setShareDisplay(saved);
      }
    } catch (cause) {
      notify("error", cause instanceof Error ? cause.message : t("Failed to save monitor display."));
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (row: MonitorDisplay) => {
    try {
      await api<MonitorDisplay>(`/monitor-displays/${row.id}`, {
        method: "POST",
        body: JSON.stringify({
          name: row.name,
          dashboardKey: row.dashboardKey,
          plant: row.plant,
          theme: row.theme,
          isActive: !row.isActive,
        }),
      });
      await loadAll();
      notify("success", t("Monitor display updated."));
    } catch (cause) {
      notify("error", cause instanceof Error ? cause.message : t("Failed to update monitor display."));
    }
  };

  const removeDisplay = async (row: MonitorDisplay) => {
    try {
      await api<void>(`/monitor-displays/${row.id}`, { method: "DELETE" });
      await loadAll();
      notify("success", t("Monitor display deleted."));
    } catch (cause) {
      notify("error", cause instanceof Error ? cause.message : t("Failed to delete monitor display."));
    }
  };

  const shareUrl = shareDisplay ? `${window.location.origin}/monitor/${shareDisplay.code}` : "";
  const qrSvg = useMemo(() => (shareUrl ? generateQrSvg(shareUrl, 220) : ""), [shareUrl]);

  const copyShareUrl = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      notify("error", t("Could not copy to clipboard."));
    }
  };

  const downloadQr = () => {
    if (!qrSvg || !shareDisplay) return;
    const blob = new Blob([qrSvg], { type: "image/svg+xml;charset=utf-8" });
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href;
    link.download = `monitor-${shareDisplay.code}.svg`;
    link.click();
    URL.revokeObjectURL(href);
  };

  return (
    <div className={ui.page}>
      <PageHeader
        breadcrumb={["Administration"]}
        title="Monitor Displays"
        subtitle="Configure anonymous TV wallboard links and QR codes per plant and theme."
        actions={
          <button type="button" className={ui.btnPrimary} onClick={openCreate}>
            <Plus size={15} />
            <span>{t("New monitor link")}</span>
          </button>
        }
      />

      <DataTable
        rows={rows}
        rowKey={(row) => row.id}
        isLoading={loading}
        emptyText="No monitor displays configured yet."
        columns={[
          {
            key: "name",
            header: "Display",
            cell: (row) => (
              <div className="flex items-center gap-2.5">
                <Monitor size={15} className="shrink-0 text-slate-400" />
                <div>
                  <div className="font-semibold text-slate-900">{row.name}</div>
                  <div className="text-xs text-slate-400">/monitor/{row.code}</div>
                </div>
              </div>
            ),
          },
          {
            key: "dashboard",
            header: "Dashboard",
            cell: (row) => dashboardLabels.get(row.dashboardKey) ?? row.dashboardKey,
          },
          {
            key: "plant",
            header: "Plant",
            cell: (row) => (
              <span className={ui.badgeNeutral}>
                {row.plant === "ALL" ? t("All Plants") : `Plant ${row.plant}`}
              </span>
            ),
          },
          {
            key: "theme",
            header: "Theme",
            cell: (row) => (
              <span className={row.theme === "dark" ? "rounded bg-slate-800 px-2 py-0.5 text-xs font-semibold text-white" : ui.badgeNeutral}>
                {row.theme === "dark" ? t("Dark") : t("Light")}
              </span>
            ),
          },
          {
            key: "status",
            header: "Status",
            cell: (row) => (
              <span className={row.isActive ? ui.statusFulfilled : ui.statusCancelled}>
                {t(row.isActive ? "Active" : "Disabled")}
              </span>
            ),
          },
          {
            key: "actions",
            header: "",
            className: "text-right whitespace-nowrap",
            cell: (row) => (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  className={ui.btnLink}
                  onClick={() => {
                    setCopied(false);
                    setShareDisplay(row);
                  }}
                >
                  <span className="inline-flex items-center gap-1">
                    <QrCode size={13} />
                    {t("Link & QR")}
                  </span>
                </button>
                <button type="button" className={ui.btnLink} onClick={() => openEdit(row)}>
                  {t("Edit")}
                </button>
                <button type="button" className={ui.btnLink} onClick={() => void toggleActive(row)}>
                  {t(row.isActive ? "Disable" : "Enable")}
                </button>
                <button type="button" className={ui.btnLinkDanger} onClick={() => void removeDisplay(row)}>
                  {t("Delete")}
                </button>
              </div>
            ),
          },
        ]}
      />

      <Drawer
        open={drawerOpen}
        onClose={() => !saving && setDrawerOpen(false)}
        title={editing ? "Edit monitor display" : "New monitor display"}
        subtitle="Select the dashboard, plant scope, and visual theme for this TV link."
      >
        <form onSubmit={(e) => void submitForm(e)} className="space-y-4">
          <label className={ui.label}>
            <span>{t("Display name")}</span>
            <input
              type="text"
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("e.g. TV Plant 1 - Production Floor")}
              className={ui.input}
            />
          </label>

          <label className={ui.label}>
            <span>{t("Dashboard")}</span>
            <Select
              value={dashboardKey}
              onChange={setDashboardKey}
              options={catalog.dashboards.map((d) => ({ value: d.key, label: d.label }))}
            />
          </label>

          <label className={ui.label}>
            <span>{t("Plant")}</span>
            <Select
              value={plant}
              onChange={setPlant}
              options={catalog.plants.map((p) => ({
                value: p,
                label: p === "ALL" ? "All Plants" : `Plant ${p}`,
              }))}
            />
          </label>

          <div className={ui.label}>
            <span>{t("Theme")}</span>
            <div className={ui.segmentedWrap}>
              <button
                type="button"
                onClick={() => setTheme("dark")}
                className={ui.cx(ui.segmentedBtn, theme === "dark" && ui.segmentedBtnActive)}
              >
                {t("Dark (TV)")}
              </button>
              <button
                type="button"
                onClick={() => setTheme("light")}
                className={ui.cx(ui.segmentedBtn, theme === "light" && ui.segmentedBtnActive)}
              >
                {t("Light")}
              </button>
            </div>
          </div>

          {editing && (
            <label className="inline-flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
              <span>{t("Active link")}</span>
            </label>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button type="button" disabled={saving} onClick={() => setDrawerOpen(false)} className={ui.btnSecondary}>
              {t("Cancel")}
            </button>
            <button type="submit" disabled={saving} className={ui.btnPrimary}>
              {t(saving ? "Saving…" : editing ? "Save changes" : "Generate link & QR")}
            </button>
          </div>
        </form>
      </Drawer>

      <Dialog open={Boolean(shareDisplay)} onClose={() => setShareDisplay(null)} className="relative z-50">
        <DialogBackdrop className="fixed inset-0 bg-slate-950/30" />
        <div className="fixed inset-0 overflow-y-auto p-4 sm:p-6">
          <div className="flex min-h-full items-center justify-center">
            <DialogPanel className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <DialogTitle className="text-base font-bold text-slate-900">
                    {shareDisplay?.name}
                  </DialogTitle>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {shareDisplay?.plant === "ALL" ? t("All Plants") : `Plant ${shareDisplay?.plant}`} • {shareDisplay?.theme === "dark" ? t("Dark") : t("Light")}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={t("Close")}
                  onClick={() => setShareDisplay(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div
                  className="overflow-hidden rounded-lg border border-slate-200 bg-white p-2 shadow-xs"
                  aria-label={t("Monitor QR code")}
                  dangerouslySetInnerHTML={{ __html: qrSvg }}
                />
                <p className="text-center text-xs text-slate-500">
                  {t("Scan QR code on TV or mobile to open the fullscreen dashboard anonymously.")}
                </p>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-600">
                  {t("Shareable URL")}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    aria-label={t("Shareable URL")}
                    className={`${ui.input} text-xs font-mono`}
                  />
                  <button
                    type="button"
                    onClick={() => void copyShareUrl()}
                    className={`${ui.btnSecondary} shrink-0 px-3`}
                  >
                    {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                    <span>{t(copied ? "Copied" : "Copy")}</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <button type="button" onClick={downloadQr} className={ui.btnSecondary}>
                  <Download size={14} />
                  <span>{t("Download QR")}</span>
                </button>
                <a
                  href={shareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${ui.btnPrimary} no-underline`}
                >
                  <span>{t("Open display")}</span>
                  <ExternalLink size={14} />
                </a>
              </div>
            </DialogPanel>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
