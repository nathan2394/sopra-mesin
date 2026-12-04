import { useEffect, useState, type FormEvent } from "react";
import { notify } from "./Notification";
import type { Preform, PreformDraft, WarehouseOption } from "../types";
import { Select } from "../ui/Select";
import * as ui from "../ui/classNames";
import { Drawer } from "./Drawer";
import { t, useLanguage } from "../i18n";

interface Props {
  initial?: Preform | null;
  warehouseOptions: WarehouseOption[];
  onSave: (draft: PreformDraft) => Promise<void>;
  onCancel: () => void;
}

const emptyDraft = (): PreformDraft => ({ name: "", warehouseCode: "WH01-2", qty: 0, damagedQty: 0 });

const toDraft = (preform: Preform): PreformDraft => ({
  name: preform.name,
  warehouseCode: preform.warehouseCode,
  qty: preform.qty,
  damagedQty: preform.damagedQty,
});

export function PreformForm({ initial, warehouseOptions, onSave, onCancel }: Props) {
  useLanguage();
  const [draft, setDraft] = useState<PreformDraft>(initial ? toDraft(initial) : emptyDraft());
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(initial ? toDraft(initial) : emptyDraft());
    setError("");
  }, [initial]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();

    if (!draft.name.trim() || draft.qty < 0 || draft.damagedQty < 0 || draft.damagedQty > draft.qty) {
      setError("Isi nama preform. Stock dan damaged minimal 0; damaged tidak boleh melebihi stock.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      await onSave({ ...draft, name: draft.name.trim() });
    } catch (cause) {
      notify("error", cause instanceof Error ? cause.message : "Preform belum dapat disimpan.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer title={initial ? "Edit preform" : "New preform"} onClose={onCancel} ariaLabel="Preform">
      <form className="space-y-5" onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className={`${ui.label} sm:col-span-2`}>
            {t("Preform name")}
            <input
              required
              className={ui.input}
              placeholder="Kale 500"
              value={draft.name}
              onChange={(event) => setDraft({ ...draft, name: event.target.value })}
            />
            <span className="text-xs font-normal text-slate-500">{t("Shown as")} Pf {draft.name.trim() || "..."}</span>
          </label>

          <label className={ui.label}>
            {t("Plant")}
            <Select
              value={draft.warehouseCode}
              onChange={(warehouseCode) => setDraft({ ...draft, warehouseCode })}
              options={warehouseOptions.map((warehouse) => ({ value: warehouse.code, label: warehouse.name }))}
            />
          </label>

          <label className={ui.label}>
            {t("Stock")}
            <input
              required
              min={0}
              step={1}
              type="number"
              className={ui.input}
              placeholder={t("e.g. 100")}
              value={draft.qty}
              onChange={(event) => setDraft({ ...draft, qty: Number(event.target.value) })}
            />
          </label>
          <label className={ui.label}>
            {t("Damaged")}
            <input
              required
              min={0}
              max={draft.qty}
              step={1}
              type="number"
              className={ui.input}
              placeholder={t("e.g. 0")}
              value={draft.damagedQty}
              onChange={(event) => setDraft({ ...draft, damagedQty: Number(event.target.value) })}
            />
          </label>
        </div>

        {error && <div className={ui.bannerError}>{error}</div>}

        <div className="flex justify-end gap-2.5">
          <button type="button" className={ui.btnSecondary} onClick={onCancel}>{t("Cancel")}</button>
          <button type="submit" className={ui.btnPrimary} disabled={saving}>
            {t(saving ? "Saving..." : initial ? "Save changes" : "Add preform")}
          </button>
        </div>
      </form>
    </Drawer>
  );
}
