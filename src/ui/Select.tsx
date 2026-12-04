import { useState } from "react";
import { Combobox, ComboboxButton, ComboboxInput, ComboboxOption, ComboboxOptions } from "@headlessui/react";
import { Check, ChevronsUpDown, X } from "lucide-react";
import { cx, input, selectButton } from "./classNames";
import { t, useLanguage } from "../i18n";

export interface SelectOption {
  value: string;
  label: string;
}

interface Props {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  maxVisible?: number;
  fiveRowOptions?: boolean;
  portal?: boolean;
  buttonClassName?: string;
  className?: string;
  disabled?: boolean;
  ariaLabel?: string;
}

export function Select({ value, onChange, options, placeholder, maxVisible, fiveRowOptions, portal, buttonClassName, className, disabled, ariaLabel }: Props) {
  useLanguage();
  const [query, setQuery] = useState("");
  const selected = options.find((option) => option.value === value);
  const visible = options.filter((option) => `${option.label} ${option.value}`.toLowerCase().includes(query.trim().toLowerCase())).slice(0, maxVisible);

  return <Combobox value={value} onChange={(next) => next !== null && onChange(next)} onClose={() => setQuery("")} disabled={disabled} immediate>
    <div className={cx("relative", className)}>
      <ComboboxInput aria-label={t(ariaLabel ?? "Search options")} placeholder={placeholder ? t(placeholder) : undefined} className={cx(buttonClassName ?? selectButton, "pr-8")} displayValue={() => selected ? t(selected.label) : value} onChange={event => setQuery(event.target.value)} />
      <ComboboxButton aria-label={t("Open options")} className="absolute inset-y-0 right-0 flex items-center px-2 text-slate-400"><ChevronsUpDown className="h-4 w-4" /></ComboboxButton>
      <ComboboxOptions anchor={portal ? "bottom start" : undefined} portal={portal} transition className={cx(
        "mt-1 max-h-64 max-w-[calc(100vw-2rem)] overflow-auto rounded-md border border-slate-200 bg-white py-1 text-sm shadow-lg focus:outline-none data-closed:opacity-0",
        portal ? "z-[55] w-[var(--input-width)] max-h-56 overscroll-contain border-slate-300 [scrollbar-gutter:stable]" : "absolute left-0 top-full z-50 w-max min-w-full",
        fiveRowOptions && "max-h-[190px]!",
      )}>
        {visible.map((option) => <ComboboxOption key={option.value} value={option.value} className={({ focus }) => cx("relative cursor-pointer py-2 pr-3 pl-8 select-none", focus ? "bg-brand-600 text-white" : "text-slate-800")}>
          {({ selected: active }) => <><span className={cx("block whitespace-normal", active && "font-semibold")}>{t(option.label)}</span>{active && <span className="absolute inset-y-0 left-0 flex items-center pl-2.5"><Check className="h-4 w-4" /></span>}</>}
        </ComboboxOption>)}
        {visible.length === 0 && <p className="px-3 py-2 text-xs text-slate-500">{t("No options found.")}</p>}
      </ComboboxOptions>
    </div>
  </Combobox>;
}

interface CreatableSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: string[];
}

export function CreatableSelect({ value, onChange, options }: CreatableSelectProps) {
  useLanguage();
  const visible = options.filter((option) => option.toLowerCase().includes(value.toLowerCase()));

  return <Combobox value={value} onChange={(next) => next !== null && onChange(next)} immediate>
    <div className="relative">
      <ComboboxInput className={`${input} pr-8`} placeholder={t("Choose or type a reason")} displayValue={(selected: string) => selected} onChange={(event) => onChange(event.target.value)} />
      <ComboboxButton className="absolute inset-y-0 right-0 flex items-center px-2 text-slate-400"><ChevronsUpDown size={15} /></ComboboxButton>
      <ComboboxOptions className="absolute left-0 top-full z-50 mt-1 max-h-52 w-full overflow-auto rounded-md border border-slate-200 bg-white py-1 text-xs shadow-lg empty:invisible">
        {visible.map((option) => <ComboboxOption key={option} value={option} className="group flex cursor-pointer items-center gap-2 px-2.5 py-2 text-slate-700 data-focus:bg-brand-600 data-focus:text-white">
          <Check size={14} className="invisible group-data-selected:visible" />
          <span>{option}</span>
        </ComboboxOption>)}
      </ComboboxOptions>
    </div>
  </Combobox>;
}

interface MultiSelectProps {
  values: string[];
  onChange: (values: string[]) => void;
  options: SelectOption[];
  disabled?: boolean;
}

export function MultiSelect({ values, onChange, options, disabled }: MultiSelectProps) {
  const language = useLanguage();
  const [query, setQuery] = useState("");
  const selected = options.filter((option) => values.includes(option.value));
  const visible = options.filter((option) => `${option.label} ${option.value}`.toLowerCase().includes(query.trim().toLowerCase()));

  return <div className="space-y-2">
    <Combobox multiple value={values} onChange={onChange} onClose={() => setQuery("")} disabled={disabled} immediate>
      <div className="relative">
        <ComboboxInput aria-label={t("Search options")} placeholder={t("Select machines")} className={cx(selectButton, "pr-8")} displayValue={() => selected.length === 0 ? "" : selected.length === 1 ? t(selected[0].label) : language === "id-ID" ? `${selected.length} mesin dipilih` : `${selected.length} machines selected`} onChange={event => setQuery(event.target.value)} />
        <ComboboxButton aria-label={t("Open options")} className="absolute inset-y-0 right-0 flex items-center px-2 text-slate-400"><ChevronsUpDown className="h-4 w-4" /></ComboboxButton>
        <ComboboxOptions transition className="absolute left-0 top-full z-50 mt-1 max-h-64 w-max min-w-full max-w-[calc(100vw-2rem)] overflow-auto rounded-md border border-slate-200 bg-white py-1 text-sm shadow-lg focus:outline-none data-closed:opacity-0">
          {visible.map((option) => <ComboboxOption key={option.value} value={option.value} className={({ focus }) => cx("relative cursor-pointer py-2 pr-3 pl-8 select-none", focus ? "bg-brand-600 text-white" : "text-slate-800")}>
            {({ selected: active }) => <><span className={cx("block whitespace-normal", active && "font-semibold")}>{t(option.label)}</span>{active && <span className="absolute inset-y-0 left-0 flex items-center pl-2.5"><Check className="h-4 w-4" /></span>}</>}
          </ComboboxOption>)}
          {visible.length === 0 && <p className="px-3 py-2 text-xs text-slate-500">{t("No options found.")}</p>}
        </ComboboxOptions>
      </div>
    </Combobox>

    {selected.length > 0 && <div className="flex flex-wrap gap-2">
      {selected.map((option) => <span key={option.value} className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
        <span className="truncate">{t(option.label)}</span>
        <button
          type="button"
          aria-label={`Remove ${option.label}`}
          className="rounded-full p-0.5 text-slate-400 transition hover:bg-slate-200 hover:text-slate-700"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onChange(values.filter((value) => value !== option.value))}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </span>)}
    </div>}
  </div>;
}
