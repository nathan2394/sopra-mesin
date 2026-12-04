import { useEffect, useState, type FormEvent } from "react";
import { notify } from "./Notification";
import type { Neck, NeckDraft, WarehouseOption } from "../types";
import { Select } from "../ui/Select";
import * as ui from "../ui/classNames";
import { Drawer } from "./Drawer";
import { t, useLanguage } from "../i18n";

interface Props {
  initial?: Neck | null;
  typeOptions: string[];
  warehouseOptions: WarehouseOption[];
  onSave: (draft: NeckDraft) => Promise<void>;
  onCancel: () => void;
}

const emptyDraft = (): NeckDraft => ({ diameter: "", type: "", warehouseCode: "WH01-2", qty: 0, damagedQty: 0 });

const toDraft = (neck: Neck): NeckDraft => ({
  diameter: neck.diameter,
  type: neck.type,
  warehouseCode: neck.warehouseCode,
  qty: neck.qty,
  damagedQty: neck.damagedQty,
});

export function NeckForm({ initial, typeOptions, warehouseOptions, onSave, onCancel }: Props) {
  useLanguage();
  const [draft, setDraft] = useState<NeckDraft>(initial ? toDraft(initial) : emptyDraft());
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(initial ? toDraft(initial) : emptyDraft());
    setError("");
  }, [initial]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();

    if (draft.qty < 0 || draft.damagedQty < 0 || draft.damagedQty > draft.qty) {
      setError("Stock dan damaged minimal 0; damaged tidak boleh melebihi stock.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      await onSave({ ...draft, diameter: draft.diameter?.trim() || null, type: draft.type?.trim() || null });
    } catch (cause) {
      notify("error", cause instanceof Error ? cause.message : "Neck belum dapat disimpan.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer title={initial ? "Edit neck" : "New neck"} onClose={onCancel} ariaLabel="Neck">
      <form className="space-y-5" onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className={ui.label}>
            {t("Diameter")}
            <input
              className={ui.input}
              placeholder="38"
              value={draft.diameter ?? ""}
              onChange={(event) => setDraft({ ...draft, diameter: event.target.value })}
            />
            <span className="text-xs font-normal text-slate-500">{t("Shown as")} {['N', draft.diameter, draft.type].filter(Boolean).join(' ')}</span>
          </label>

          <label className={ui.label}>
            {t("Type")}
            <input
              list="neck-types"
              className={ui.input}
              placeholder="Snap"
              value={draft.type ?? ""}
              onChange={(event) => setDraft({ ...draft, type: event.target.value })}
            />
            <datalist id="neck-types">
              {typeOptions.map((type) => <option key={type} value={type} />)}
            </datalist>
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
            {t(saving ? "Saving..." : initial ? "Save changes" : "Add neck")}
          </button>
        </div>
      </form>
    </Drawer>
  );
}
