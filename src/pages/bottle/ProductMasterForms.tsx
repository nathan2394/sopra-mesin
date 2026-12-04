import { useEffect, useState, type FormEvent } from "react";
import { api, type PagedResult } from "../../api/client";
import { Drawer } from "../../components/Drawer";
import { Select } from "../../ui/Select";
import * as ui from "../../ui/classNames";
import type { Configuration, Mapping, Product } from "./ProductDataPanel";
import { t, useLanguage } from "../../i18n";

interface MappingFormProps {
  initial: Mapping | null;
  product: Product | null;
  onSave: (data: { productCode: string | null; orderName: string | null; productionName: string }) => Promise<void>;
  onClose: () => void;
}

export function ProductMappingForm({ initial, product, onSave, onClose }: MappingFormProps) {
  const language = useLanguage();
  const [productCode, setProductCode] = useState(product?.code ?? initial?.productCode ?? "");
  const [orderName, setOrderName] = useState(product?.name ?? initial?.orderName ?? "");
  const [productionName, setProductionName] = useState(initial?.productionName ?? "");
  const [productSearch, setProductSearch] = useState(initial?.orderName ?? "");
  const [productMatches, setProductMatches] = useState<Array<{ code: string; name: string }>>([]);
  const [showMatches, setShowMatches] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (product || productSearch.trim().length < 2) {
      setProductMatches([]);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      void api<{ items: Array<{ code: string; name: string }> }>(`/product-masters/items?page=1&pageSize=10&search=${encodeURIComponent(productSearch.trim())}`)
        .then((data) => { if (active) setProductMatches(data.items); })
        .catch(() => { if (active) setProductMatches([]); });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [product, productSearch]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await onSave({ productCode: productCode.trim() || null, orderName: orderName.trim() || null, productionName: productionName.trim() });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Order name could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  return <Drawer title={initial ? "Edit order name" : "Add order name"} subtitle={product?.name ?? initial?.orderName} onClose={onClose} ariaLabel="Order name form">
    <form onSubmit={submit} className="space-y-5">
      <p className="text-sm text-slate-600">{t("Choose the product name used on orders, then enter the name used in production.")}</p>
      {initial && !initial.productCode && <p className="text-sm text-amber-800">{t("This name is not linked to a product code yet. It may appear on more than one product.")}</p>}
      {!product && <div className="relative">
        <label className={ui.label}>{t("Find product")}
          <input className={ui.input} value={productSearch} onFocus={() => setShowMatches(true)} onChange={(event) => { setProductSearch(event.target.value); setProductCode(""); setOrderName(""); setShowMatches(true); }} placeholder={t("Search by product name or code")} autoComplete="off" />
        </label>
        {showMatches && productMatches.length > 0 && <div role="listbox" aria-label={t("Matching products")} className="absolute z-10 mt-1 max-h-52 w-full overflow-y-auto rounded-md border border-slate-200 bg-white shadow-lg">
          {productMatches.map((item) => <button key={item.code} type="button" role="option" aria-selected={productCode === item.code} className="block w-full px-3 py-2 text-left text-sm text-slate-700 hover:bg-brand-50" onClick={() => { setProductCode(item.code); setOrderName(item.name); setProductSearch(item.name); setShowMatches(false); }}><span className="font-semibold">{item.code}</span> · {item.name}</button>)}
        </div>}
      </div>}
      <label className={ui.label}>{t("Product code")}
        <input className={ui.input} value={productCode} onChange={(event) => setProductCode(event.target.value)} readOnly={Boolean(product)} placeholder={language === "id-ID" ? "Contoh: FB-000674 (jika ada)" : "e.g. FB-000674 (if available)"} />
      </label>
      <label className={ui.label}>{t("Order name")}
        <input className={ui.input} value={orderName} onChange={(event) => setOrderName(event.target.value)} readOnly={Boolean(productCode.trim())} required={!productCode.trim()} placeholder={language === "id-ID" ? "Contoh: Acaii 130 ml" : "e.g. Acaii 130 ml"} />
      </label>
      <label className={ui.label}>{t("Production name")}
        <input className={ui.input} value={productionName} onChange={(event) => setProductionName(event.target.value)} required autoFocus placeholder={language === "id-ID" ? "Contoh: Acaii 130 ml" : "e.g. Acaii 130 ml"} />
      </label>
      {error && <div role="alert" className={ui.bannerError}>{error}</div>}
      <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
        <button type="button" className={ui.btnSecondary} onClick={onClose}>{t("Cancel")}</button>
        <button type="submit" className={ui.btnPrimary} disabled={saving}>{t(saving ? "Saving…" : "Save")}</button>
      </div>
    </form>
  </Drawer>;
}

const fields = [
  { key: "productionName", label: "Production name", group: "machine" },
  { key: "machine", label: "Machine type", group: "machine" },
  { key: "preform", label: "Preform", group: "machine" },
  { key: "weightGrams", label: "Weight (g)", group: "machine", numeric: true },
  { key: "cycleTimeSeconds", label: "Seconds per cycle", group: "output", numeric: true },
  { key: "pcsPerBox", label: "Pieces per box", group: "output", numeric: true },
  { key: "pcsPerShift", label: "Pieces per shift", group: "output", numeric: true },
  { key: "boxPerShift", label: "Boxes per shift", group: "output", numeric: true },
  { key: "visual", label: "Visual", group: "output", numeric: true },
  { key: "pcsPerDay", label: "Pieces per day", group: "output", numeric: true },
  { key: "boxPerDay", label: "Boxes per day", group: "output", numeric: true },
  { key: "boxPerPallet", label: "Boxes per pallet", group: "output", numeric: true },
  { key: "dedicatedMachine", label: "Only this machine", group: "notes" },
  { key: "bannedMachine", label: "Cannot use machine", group: "notes" },
  { key: "issue", label: "Problem", group: "notes" },
  { key: "issueType", label: "Problem type", group: "notes" },
] as const;

const fieldExamples: Record<(typeof fields)[number]["key"], string> = {
  productionName: "e.g. Acaii 130 ml",
  machine: "e.g. AOKI",
  preform: "e.g. Pf Tablet 140-N38-C6",
  weightGrams: "e.g. 17",
  cycleTimeSeconds: "e.g. 11.8",
  pcsPerBox: "e.g. 455",
  pcsPerShift: "e.g. 14644",
  boxPerShift: "e.g. 32",
  visual: "e.g. 1",
  pcsPerDay: "e.g. 43932",
  boxPerDay: "e.g. 97",
  boxPerPallet: "e.g. 16",
  dedicatedMachine: "e.g. P1-AK-1",
  bannedMachine: "e.g. P1-AK-2",
  issue: "e.g. Bottle has scratches",
  issueType: "e.g. Quality",
};

interface ConfigurationFormProps {
  initial: Configuration | null;
  productionName: string;
  fixedProductionName: boolean;
  onSave: (data: Record<string, string | number | null>) => Promise<void>;
  onClose: () => void;
}

export function ProductConfigurationForm({ initial, productionName, fixedProductionName, onSave, onClose }: ConfigurationFormProps) {
  const language = useLanguage();
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((field) => [field.key, String(initial?.[field.key] ?? (field.key === "productionName" ? productionName : ""))])));
  const [productionNames, setProductionNames] = useState<string[] | null>(null);
  const [machines, setMachines] = useState<Array<{ lineCode: string; name: string }> | null>(null);
  const [preformSets, setPreformSets] = useState<Array<{ name: string; cavity: number }> | null>(null);
  const [bannedChoice, setBannedChoice] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void Promise.allSettled([
      api<string[]>("/product-masters/production-names"),
      api<PagedResult<{ lineCode: string; name: string }>>("/machines?page=1&pageSize=100"),
      api<Array<{ name: string; cavity: number }>>("/preform-sets"),
    ]).then(([names, machineRows, sets]) => {
      if (!active) return;
      setProductionNames(names.status === "fulfilled" ? names.value : []);
      setMachines(machineRows.status === "fulfilled" ? machineRows.value.items : []);
      setPreformSets(sets.status === "fulfilled" ? sets.value : []);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!bannedChoice) return;
    setValues((current) => ({ ...current, bannedMachine: [...new Set([...current.bannedMachine.split(",").map((code) => code.trim()).filter(Boolean), bannedChoice])].join(", ") }));
    setBannedChoice("");
  }, [bannedChoice]);

  const nameOptions = [...new Set([...(productionNames ?? []), values.productionName].filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const machineTypes = [...new Set([...(machines ?? []).map((machine) => machine.name), values.machine].filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const preformNames = [...new Set([...(preformSets ?? []).map((set) => set.name), values.preform].filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const bannedMachines = values.bannedMachine.split(",").map((code) => code.trim()).filter(Boolean);
  const machineCodes = [...new Set([...(machines ?? []).map((machine) => machine.lineCode), values.dedicatedMachine, ...bannedMachines].filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await onSave({
        ...Object.fromEntries(fields.map((field) => [field.key, "numeric" in field && field.numeric ? values[field.key] === "" ? null : Number(values[field.key]) : values[field.key].trim() || null])),
        cavity: preformSets?.find((set) => set.name === values.preform)?.cavity ?? (values.preform === (initial?.preform ?? "") ? initial?.cavity : null) ?? null,
        preformStatus: initial?.preformStatus ?? null,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Production setting could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  return <Drawer title={initial ? "Edit production setting" : "Add production setting"} subtitle={productionName || undefined} onClose={onClose} ariaLabel="Production setting form" widthClassName="max-w-[760px]">
    <form onSubmit={submit} className="flex flex-col gap-6">
      <p className="text-sm text-slate-600">{t("Changes here also affect other products with the same production name.")}</p>
      {(["machine", "output", "notes"] as const).map((group) => <section key={group} className="flex flex-col gap-4">
        <h3 className="border-b border-slate-200 pb-2 text-sm font-semibold text-slate-900">{t(group === "machine" ? "Machine and materials" : group === "output" ? "Production quantities" : "Machine limits and notes")}</h3>
        <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
          {fields.filter((field) => field.group === group).map((field) => {
            const choices = field.key === "productionName" && !fixedProductionName && productionNames?.length ? nameOptions
              : field.key === "machine" && machines?.length ? machineTypes
              : field.key === "preform" && preformSets?.length ? preformNames
              : field.key === "dedicatedMachine" && machines?.length ? machineCodes : null;
            if (choices) return <div key={field.key} className={ui.label}><span>{t(field.key === "preform" ? "Preform set" : field.label)}</span>
              <Select ariaLabel={field.key === "preform" ? "Preform set" : field.label} value={values[field.key]} onChange={(value) => setValues((current) => ({ ...current, [field.key]: value }))} options={[{ value: "", label: field.key === "dedicatedMachine" ? t("No dedicated machine") : language === "id-ID" ? `Pilih ${t(field.key === "preform" ? "Preform set" : field.label).toLowerCase()}` : `Select ${field.key === "preform" ? "preform set" : field.label.toLowerCase()}` }, ...choices.map((value) => ({ value, label: value }))]} maxVisible={40} portal fiveRowOptions />
            </div>;
            if (field.key === "bannedMachine" && machines?.length) return <div key={field.key} className={ui.label}><span>{t(field.label)}</span>
              <Select ariaLabel={field.label} value={bannedChoice} onChange={setBannedChoice} options={[{ value: "", label: t("Add machine") }, ...machineCodes.filter((code) => !bannedMachines.includes(code)).map((code) => ({ value: code, label: code }))]} portal fiveRowOptions />
              {bannedMachines.length > 0 && <div className="flex flex-wrap gap-2">{bannedMachines.map((code) => <span key={code} className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-700">{code}<button type="button" aria-label={`Remove ${code}`} className="rounded px-1 text-slate-500 hover:bg-slate-200 hover:text-slate-800" onClick={() => setValues((current) => ({ ...current, bannedMachine: current.bannedMachine.split(",").map((item) => item.trim()).filter((item) => item && item !== code).join(", ") }))}>×</button></span>)}</div>}
            </div>;
            return <label key={field.key} className={ui.label}>{t(field.label)}
              <input className={ui.input} type={"numeric" in field && field.numeric ? "number" : "text"} step={"numeric" in field && field.numeric ? "any" : undefined} value={values[field.key]} onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))} required={field.key === "productionName"} readOnly={field.key === "productionName" && fixedProductionName} placeholder={language === "id-ID" ? t(fieldExamples[field.key]).replace(/^e\.g\./, "Contoh:") : fieldExamples[field.key]} />
            </label>;
          })}
        </div>
      </section>)}
      {error && <div role="alert" className={ui.bannerError}>{error}</div>}
      <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
        <button type="button" className={ui.btnSecondary} onClick={onClose}>{t("Cancel")}</button>
        <button type="submit" className={ui.btnPrimary} disabled={saving}>{t(saving ? "Saving…" : "Save")}</button>
      </div>
    </form>
  </Drawer>;
}
