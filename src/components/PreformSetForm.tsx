import { useEffect, useState, type FormEvent } from "react";
import { api } from "../api/client";
import { notify } from "./Notification";
import type { HotRunner, MachineStation, Neck, Preform, PreformSet, PreformSetDraft } from "../types";
import { Select } from "../ui/Select";
import * as ui from "../ui/classNames";
import { Drawer } from "./Drawer";
import { t, useLanguage } from "../i18n";

interface Props {
  initial?: PreformSet | null;
  onSave: (draft: PreformSetDraft) => Promise<void>;
  onCancel: () => void;
}

const sameMachine = (a: string, b: string) => a.toUpperCase() === b.toUpperCase();

export function PreformSetForm({ initial, onSave, onCancel }: Props) {
  useLanguage();
  const [preforms, setPreforms] = useState<Preform[]>([]);
  const [necks, setNecks] = useState<Neck[]>([]);
  const [hotRunners, setHotRunners] = useState<HotRunner[]>([]);
  const [stations, setStations] = useState<MachineStation[]>([]);
  const [machine, setMachine] = useState(initial?.machine ?? "");
  const [preformId, setPreformId] = useState(initial ? String(initial.preformId) : "");
  const [neckId, setNeckId] = useState(initial ? String(initial.neckId) : "");
  const [hotRunnerId, setHotRunnerId] = useState(initial ? String(initial.hotRunnerId) : "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let current = true;
    void Promise.all([
      api<Preform[]>("/preforms"),
      api<Neck[]>("/necks"),
      api<HotRunner[]>("/hot-runners"),
      api<MachineStation[]>("/preform-sets/stations"),
    ])
      .then(([preformRows, neckRows, hotRunnerRows, stationRows]) => {
        if (!current) return;
        setPreforms(preformRows);
        setNecks(neckRows);
        setHotRunners(hotRunnerRows);
        setStations(stationRows);
        setMachine((value) => value || stationRows[0]?.machine || "");
      })
      .catch((cause) => {
        if (current) setError(cause instanceof Error ? cause.message : "Pilihan preform, neck, dan hot runner belum dapat dimuat.");
      });
    return () => { current = false; };
  }, []);

  const hotRunnerRows = hotRunners.filter((row) => sameMachine(row.machine, machine));
  const preform = preforms.find((row) => String(row.id) === preformId);
  const neck = necks.find((row) => String(row.id) === neckId);
  const hotRunner = hotRunnerRows.find((row) => String(row.id) === hotRunnerId);
  const station = stations.find((row) => sameMachine(row.machine, machine))?.station;
  const needed = hotRunner && station ? hotRunner.cavity * station : null;
  const enough = neck && needed !== null ? neck.qty >= needed : false;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();

    if (!preform || !neck || !hotRunner) {
      setError("Pilih preform, neck, tipe mesin, dan hot runner sebelum menyimpan.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      await onSave({ preformId: preform.id, neckId: neck.id, hotRunnerId: hotRunner.id });
    } catch (cause) {
      notify("error", cause instanceof Error ? cause.message : "Preform set belum dapat disimpan.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer title={initial ? "Edit preform set" : "New preform set"} onClose={onCancel} ariaLabel="Preform set">
      <form className="space-y-5" onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className={ui.label}>
            {t("Preform")}
            <Select
              value={preformId}
              onChange={setPreformId}
              placeholder={t("Select preform")}
              options={preforms.map((row) => ({ value: String(row.id), label: row.code }))}
            />
          </label>

          <label className={ui.label}>
            {t("Neck")}
            <Select
              value={neckId}
              onChange={setNeckId}
              placeholder={t("Select neck")}
              options={necks.map((row) => ({ value: String(row.id), label: row.code }))}
            />
          </label>
        </div>

        <div className={ui.label}>
          {t("Machine type")}
          <div className={`${ui.segmentedWrap} self-start`} role="radiogroup" aria-label={t("Machine type")}>
            {stations.map((row) => (
              <button
                key={row.machine}
                type="button"
                role="radio"
                aria-checked={sameMachine(row.machine, machine)}
                className={`${ui.segmentedBtn} ${sameMachine(row.machine, machine) ? ui.segmentedBtnActive : "hover:bg-slate-50"}`}
                onClick={() => {
                  setMachine(row.machine);
                  setHotRunnerId("");
                }}
              >
                {row.machine}
              </button>
            ))}
          </div>
          <span className="text-xs font-normal text-slate-500">
            {t("Station")}: {stations.map((row) => `${row.machine} ${row.station}`).join(" · ")}
          </span>
        </div>

        <label className={ui.label}>
          {t("Hot runner")}
          <Select
            value={hotRunnerId}
            onChange={setHotRunnerId}
            placeholder={t("Select hot runner")}
            options={hotRunnerRows.map((row) => ({ value: String(row.id), label: `C${row.cavity}` }))}
          />
          <span className="text-xs font-normal text-slate-500">{t("Only hot runners of the selected machine type are listed.")}</span>
        </label>

        {preform && neck && hotRunner && needed !== null && (
          <div className="rounded-lg border border-brand-200 bg-brand-50 p-4" aria-live="polite">
            <div className="text-xs font-semibold text-brand-700">{t("Preview")}</div>
            <div className="mt-1.5 text-lg font-bold text-slate-900">{preform.code}-{neck.code}-C{hotRunner.cavity}</div>
            <div className="mt-3 flex flex-wrap items-baseline gap-2.5 text-sm text-slate-600">
              <span>{t("Cavity")} <b className="text-slate-900">{hotRunner.cavity}</b></span>
              <span>×</span>
              <span>{t("Station")} <b className="text-slate-900">{station}</b></span>
              <span>=</span>
              <span><b className="text-2xl text-brand-600">{needed}</b> {t("neck needed")}</span>
            </div>
            <div className="mt-3 flex items-center gap-2.5 border-t border-brand-200 pt-3 text-sm text-slate-600">
              <span>{t("Neck stock")} <b className="text-slate-900">{neck.qty}</b></span>
              <span className={enough ? ui.statusFulfilled : ui.statusCancelled}>{t(enough ? "Enough" : "Short")}</span>
            </div>
          </div>
        )}

        {error && <div className={ui.bannerError}>{error}</div>}

        <div className="flex justify-end gap-2.5">
          <button type="button" className={ui.btnSecondary} onClick={onCancel}>{t("Cancel")}</button>
          <button type="submit" className={ui.btnPrimary} disabled={saving}>
            {t(saving ? "Saving..." : initial ? "Save changes" : "Add preform set")}
          </button>
        </div>
      </form>
    </Drawer>
  );
}
