import { useEffect, useState, type ReactNode } from "react";
import { LoaderCircle, Plus } from "lucide-react";
import { api } from "../../api/client";
import { useModulePermissions } from "../../auth/permissions";
import { Drawer } from "../../components/Drawer";
import { notify } from "../../components/Notification";
import { PageHeader } from "../../components/PageHeader";
import { DataTable } from "../../ui/DataTable";
import { StatCard, StatsRow } from "../../ui/StatCard";
import { Select } from "../../ui/Select";
import * as ui from "../../ui/classNames";
import { ProductConfigurationForm, ProductMappingForm } from "./ProductMasterForms";
import { t, useLanguage } from "../../i18n";

type Kind = "products" | "mappings" | "configurations";
export type Product = { code: string; name: string; category: string; lastFetchedAt: string };
export type Mapping = { id: number; productCode: string | null; orderName: string; productionName: string; matchedProducts: number; configurations: number };
export type Configuration = { id: number; productionName: string; machine: string; preform: string; preformStatus: string; cavity: number | null; weightGrams: string | null; cycleTimeSeconds: string | null; pcsPerBox: string | null; pcsPerShift: string | null; boxPerShift: string | null; visual: string | null; pcsPerDay: string | null; boxPerDay: string | null; boxPerPallet: string | null; dedicatedMachine: string | null; bannedMachine: string | null; issue: string | null; issueType: string | null };
type ProductSummary = { products?: number; categories?: number; mappings?: number; matchedToApi?: number; withConfigurations?: number; needsReview?: number; configurations?: number; productionNames?: number; machineTypes?: number; withIssues?: number };
type ProductPage = { items: Array<Product | Mapping | Configuration>; page: number; pageSize: number; totalItems: number; totalPages: number; summary: ProductSummary; filters?: { categories?: string[]; machines?: string[] } };
type ProductDetail = { product: Product; mappings: Mapping[]; productionNames: string[]; configurations: Configuration[] };

export function ProductDataPanel({ kind, navigation }: { kind: Kind; navigation?: ReactNode }) {
  const language = useLanguage();
  const { create: canCreate, update: canUpdate } = useModulePermissions("bottle");
  const [rows, setRows] = useState<Array<Product | Mapping | Configuration>>([]);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [mappingStatus, setMappingStatus] = useState("all");
  const [machineFilter, setMachineFilter] = useState("");
  const [issueFilter, setIssueFilter] = useState("all");
  const [filterOptions, setFilterOptions] = useState<{ categories?: string[]; machines?: string[] }>({});
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [summary, setSummary] = useState<ProductSummary>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [productDetail, setProductDetail] = useState<ProductDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [mappingForm, setMappingForm] = useState<Mapping | null | undefined>();
  const [configurationForm, setConfigurationForm] = useState<Configuration | null | undefined>();
  const [mappingProduct, setMappingProduct] = useState<Product | null>(null);
  const [configurationName, setConfigurationName] = useState("");
  const [returnProduct, setReturnProduct] = useState<Product | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize), search });
    if (kind === "products" && categoryFilter) params.set("category", categoryFilter);
    if (kind === "mappings" && mappingStatus !== "all") params.set("status", mappingStatus);
    if (kind === "configurations") { if (machineFilter) params.set("machine", machineFilter); if (issueFilter !== "all") params.set("issue", issueFilter); }
    api<ProductPage>(`/product-masters/${kind === "products" ? "items" : kind}?${params}`)
      .then((data) => { if (active) { setRows(data.items); setTotalItems(data.totalItems); setTotalPages(data.totalPages); setSummary(data.summary); setFilterOptions(data.filters ?? {}); } })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Data could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [kind, page, pageSize, search, categoryFilter, mappingStatus, machineFilter, issueFilter, refresh, language]);

  useEffect(() => {
    if (!selectedProduct) return;
    let active = true;
    setProductDetail(null);
    setDetailError("");
    setDetailLoading(true);
    api<ProductDetail>(`/product-masters/items/${encodeURIComponent(selectedProduct.code)}`)
      .then((data) => { if (active) setProductDetail(data); })
      .catch((cause) => { if (active) setDetailError(cause instanceof Error ? cause.message : "Product details could not be loaded."); })
      .finally(() => { if (active) setDetailLoading(false); });
    return () => { active = false; };
  }, [selectedProduct, refresh, language]);

  const titles = { products: "Products", mappings: "Order names", configurations: "Production settings" };
  const pagination = { page, pageSize, totalItems, totalPages, onPageChange: setPage, onPageSizeChange: (size: number) => { setPageSize(size); setPage(1); }, label: titles[kind] };

  return (
    <div className={ui.page}>
      <PageHeader breadcrumb={[]} title="Product master" subtitle={kind === "products" ? "Products from the daily update. You can view them here." : kind === "mappings" ? "Connect an order name to the name used in production." : "Machine settings used to make each product."} actions={canCreate && kind === "configurations" ? <button type="button" className={ui.btnPrimary} onClick={() => { setConfigurationName(""); setReturnProduct(null); setConfigurationForm(null); }}><Plus size={15} /> {t("Add setting")}</button> : canCreate && kind === "mappings" ? <button type="button" className={ui.btnPrimary} onClick={() => { setReturnProduct(null); setMappingProduct(null); setMappingForm(null); }}><Plus size={15} /> {t("Add order name")}</button> : undefined} />
      <StatsRow>
        {kind === "products" ? <>
          <StatCard value={summary.products ?? 0} label="Products" />
          <StatCard value={summary.categories ?? 0} label="Product types" />
        </> : kind === "mappings" ? <>
          <StatCard value={summary.mappings ?? 0} label="Order names" />
          <StatCard value={summary.matchedToApi ?? 0} label="In product list" />
          <StatCard value={summary.withConfigurations ?? 0} label="With machine settings" />
          <StatCard value={summary.needsReview ?? 0} label="Names to check" />
        </> : <>
          <StatCard value={summary.configurations ?? 0} label="Machine settings" />
          <StatCard value={summary.productionNames ?? 0} label="Production names" />
          <StatCard value={summary.machineTypes ?? 0} label="Machine types" />
          <StatCard value={summary.withIssues ?? 0} label="Problems noted" />
        </>}
      </StatsRow>
      {navigation}
      <div className={ui.filtersRow}>
        <input className={ui.searchInput} aria-label={`Search ${t(titles[kind])}`} placeholder={t(kind === "products" ? "Search product name or code..." : kind === "mappings" ? "Search order name or product code..." : "Search production name or machine...")} value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
        {kind === "products" && <>
          <Select ariaLabel="Filter products by category" value={categoryFilter} onChange={(value) => { setCategoryFilter(value); setPage(1); }} buttonClassName={ui.filterSelectButton} options={[{ value: "", label: t("All categories") }, ...(filterOptions.categories ?? []).map((category) => ({ value: category, label: category }))]} />
        </>}
        {kind === "mappings" && <Select ariaLabel="Filter order names by status" value={mappingStatus} onChange={(value) => { setMappingStatus(value); setPage(1); }} buttonClassName={ui.filterSelectButton} options={[{ value: "all", label: t("All names") }, { value: "ready", label: t("Ready") }, { value: "review", label: t("Needs review") }]} />}
        {kind === "configurations" && <>
          <Select ariaLabel="Filter settings by machine" value={machineFilter} onChange={(value) => { setMachineFilter(value); setPage(1); }} buttonClassName={ui.filterSelectButton} options={[{ value: "", label: t("All machines") }, ...(filterOptions.machines ?? []).map((machine) => ({ value: machine, label: machine }))]} />
          <Select ariaLabel="Filter settings by problem" value={issueFilter} onChange={(value) => { setIssueFilter(value); setPage(1); }} buttonClassName={ui.filterSelectButton} options={[{ value: "all", label: t("All problems") }, { value: "with", label: t("With problem") }, { value: "without", label: t("No problem") }]} />
        </>}
        <span className={ui.filterSummary}>{rows.length} {t("of")} {totalItems.toLocaleString(language)} {language === "id-ID" ? "ditampilkan" : "shown"}</span>
      </div>
      {error && <div role="alert" className={`${ui.bannerError} mb-4`}>{error}</div>}
      {kind === "products" ? (
        <DataTable rows={rows as Product[]} rowKey={(row) => row.code} isLoading={loading} emptyText="No products found." pagination={pagination} columns={[
          { key: "code", header: "Code", className: "whitespace-nowrap", cell: (row) => <span className="font-semibold text-slate-800">{row.code}</span> },
          { key: "name", header: "Product", cell: (row) => <span className="font-medium text-slate-800">{row.name}</span> },
          { key: "category", header: "Category", cell: (row) => row.category },
          { key: "actions", header: "", className: "whitespace-nowrap text-right", cell: (row) => <button type="button" className={ui.btnLink} onClick={() => setSelectedProduct(row)} aria-label={`${t("View details")}: ${row.name}`}>{t("View details")}</button> },
        ]} />
      ) : kind === "mappings" ? (
        <DataTable rows={rows as Mapping[]} rowKey={(row) => row.id} isLoading={loading} emptyText="No order names found." pagination={pagination} columns={[
          { key: "order", header: "Order name", cell: (row) => row.orderName },
          { key: "production", header: "Production name", cell: (row) => <span className="font-medium text-slate-800">{row.productionName}</span> },
          { key: "code", header: "Product code", cell: (row) => row.productCode || "—" },
          { key: "api", header: "Products found", cell: (row) => row.matchedProducts || <span className="text-amber-700">{t("None")}</span> },
          { key: "config", header: "Machine settings", cell: (row) => row.configurations || <span className="text-amber-700">{t("None")}</span> },
          ...(canUpdate ? [{ key: "actions", header: "", cell: (row: Mapping) => <button type="button" className={ui.btnLink} onClick={() => { setReturnProduct(null); setMappingProduct(null); setMappingForm(row); }}>{t("Edit")}</button> }] : []),
        ]} />
      ) : (
        <DataTable rows={rows as Configuration[]} rowKey={(row) => row.id} isLoading={loading} emptyText="No production settings found." pagination={pagination} columns={[
          { key: "name", header: "Production name", cell: (row) => <span className="font-medium text-slate-800">{row.productionName}</span> },
          { key: "machine", header: "Machine", cell: (row) => row.machine || "—" },
          { key: "preform", header: "Preform", cell: (row) => row.preform || "—" },
          { key: "cycle", header: "Seconds per cycle", cell: (row) => Number(row.cycleTimeSeconds) > 1000 ? <span className="text-amber-700" title={t("Check Excel value")}>{row.cycleTimeSeconds} · {language === "id-ID" ? "Periksa" : "Check"}</span> : row.cycleTimeSeconds || "—" },
          { key: "box", header: "Pieces per box", cell: (row) => row.pcsPerBox || "—" },
          { key: "dedicated", header: "Only this machine", cell: (row) => row.dedicatedMachine || "—" },
          { key: "banned", header: "Cannot use machine", cell: (row) => row.bannedMachine || "—" },
          ...(canUpdate ? [{ key: "actions", header: "", cell: (row: Configuration) => <button type="button" className={ui.btnLink} onClick={() => { setReturnProduct(null); setConfigurationName(row.productionName); setConfigurationForm(row); }}>{t("Edit")}</button> }] : []),
        ]} />
      )}
      {selectedProduct && <Drawer title={selectedProduct.name} subtitle={selectedProduct.code} onClose={() => setSelectedProduct(null)} ariaLabel={`Product details: ${selectedProduct.name}`} widthClassName="max-w-[760px]">
        <div className="flex flex-wrap gap-2 text-sm text-slate-600">
          <span className="rounded-md bg-slate-100 px-2.5 py-1">{selectedProduct.category || t("No category")}</span>
        </div>
        {detailLoading && <p role="status" className="flex items-center gap-2 py-8 text-sm text-slate-600"><LoaderCircle size={18} className="animate-spin" />{t("Loading product details…")}</p>}
        {detailError && <div role="alert" className={ui.bannerError}>{detailError}</div>}
        {productDetail && <>
          <section className="border-b border-slate-200 pb-5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-semibold text-slate-900">{t("Order name")}</h3>
              {canCreate && productDetail.mappings.length === 0 && <button type="button" className={ui.btnSecondary} onClick={() => { setReturnProduct(selectedProduct); setMappingProduct(selectedProduct); setMappingForm(null); setSelectedProduct(null); }}><Plus size={15} /> {t("Add order name")}</button>}
            </div>
            {productDetail.mappings.length === 0 ? <p className="mt-2 text-sm text-slate-600">{t("No production name is linked to this product yet.")}</p> : productDetail.mappings.map((mapping) => <div key={mapping.id} className="mt-3 flex items-start justify-between gap-3">
              <div><p className="text-xs text-slate-500">{t("Production name")}</p><p className="mt-2 font-medium text-slate-800">{mapping.productionName}</p></div>
              {canUpdate && <button type="button" className={ui.btnLink} onClick={() => { setReturnProduct(selectedProduct); setMappingProduct(null); setMappingForm(mapping); setSelectedProduct(null); }}>{t("Edit")}</button>}
            </div>)}
          </section>
          <div className="flex flex-col gap-5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-semibold text-slate-900">{t("Production settings")}</h3>
              {canCreate && productDetail.productionNames.length > 0 && <button type="button" className={ui.btnSecondary} onClick={() => { setReturnProduct(selectedProduct); setConfigurationName(productDetail.productionNames[0]); setConfigurationForm(null); setSelectedProduct(null); }}><Plus size={15} /> {t("Add setting")}</button>}
            </div>
            {productDetail.configurations.length === 0 ? <p className="text-sm text-slate-600">{t("No machine settings for this product yet.")}</p> : <p className="text-sm text-slate-600">{language === "id-ID" ? `${productDetail.configurations.length} pengaturan mesin ditemukan` : `${productDetail.configurations.length} machine ${productDetail.configurations.length === 1 ? "setting" : "settings"} found`}</p>}
            {productDetail.configurations.map((setting, index) => <section key={setting.id} className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
              <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-3">
                <h3 className="font-semibold text-slate-900">{setting.machine || `Setting ${index + 1}`}</h3>
                <div className="flex items-center gap-2">
                  {productDetail.configurations.length > 1 && <span className="text-xs text-slate-500">{language === "id-ID" ? `Pilihan ${index + 1} dari ${productDetail.configurations.length}` : `Option ${index + 1} of ${productDetail.configurations.length}`}</span>}
                  {canUpdate && <button type="button" className={ui.btnLink} onClick={() => { setReturnProduct(selectedProduct); setConfigurationName(setting.productionName); setConfigurationForm(setting); setSelectedProduct(null); }}>{t("Edit")}</button>}
                </div>
              </div>
              {setting.productionName !== selectedProduct.name && <p className="mb-4 text-sm text-slate-600">{t("Production name")}: <span className="font-medium text-slate-800">{setting.productionName}</span></p>}
              <dl className="grid gap-x-5 gap-y-6 text-sm sm:grid-cols-2">
                {([
                  ["Machine", setting.machine], ["Preform", setting.preform],
                  ["Weight (g)", setting.weightGrams], ["Seconds per cycle", setting.cycleTimeSeconds], ["Pieces per box", setting.pcsPerBox],
                  ["Pieces per shift", setting.pcsPerShift], ["Boxes per shift", setting.boxPerShift], ["Visual", setting.visual],
                  ["Pieces per day", setting.pcsPerDay], ["Boxes per day", setting.boxPerDay], ["Boxes per pallet", setting.boxPerPallet],
                  ["Only this machine", setting.dedicatedMachine], ["Cannot use machine", setting.bannedMachine],
                  ["Problem", setting.issue], ["Problem type", setting.issueType],
                ] as Array<[string, string | number | null]>).map(([label, value]) => <div key={label}>
                  <dt className="text-xs font-medium text-slate-500">{t(label)}</dt>
                  <dd className="mt-2 break-words font-medium text-slate-800">{value === null || value === "" ? "—" : typeof value === "number" || (typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value)) ? Number(value).toLocaleString(language, { maximumFractionDigits: 3 }) : value}{label === "Seconds per cycle" && Number(value) > 1000 && <span className="ml-2 text-xs font-medium text-amber-700">{t("Check Excel value")}</span>}</dd>
                </div>)}
              </dl>
            </section>)}
          </div>
        </>}
      </Drawer>}
      {mappingForm !== undefined && <ProductMappingForm key={mappingForm?.id ?? mappingProduct?.code ?? "new"} initial={mappingForm} product={mappingForm ? null : mappingProduct} onClose={() => { setMappingForm(undefined); setSelectedProduct(returnProduct); setReturnProduct(null); }} onSave={async (data) => {
        await api(`/product-masters/mappings${mappingForm ? `/${mappingForm.id}` : ""}`, { method: "POST", body: JSON.stringify(data) });
        notify("success", mappingForm ? "Order name updated." : "Order name added.");
        setMappingForm(undefined);
        setSelectedProduct(returnProduct);
        setReturnProduct(null);
        setRefresh((value) => value + 1);
      }} />}
      {configurationForm !== undefined && <ProductConfigurationForm key={configurationForm?.id ?? configurationName ?? "new"} initial={configurationForm} productionName={configurationName} fixedProductionName={Boolean(returnProduct)} onClose={() => { setConfigurationForm(undefined); setSelectedProduct(returnProduct); setReturnProduct(null); }} onSave={async (data) => {
        await api(`/product-masters/configurations${configurationForm ? `/${configurationForm.id}` : ""}`, { method: "POST", body: JSON.stringify(data) });
        notify("success", configurationForm ? "Production setting updated." : "Production setting added.");
        setConfigurationForm(undefined);
        setSelectedProduct(returnProduct);
        setReturnProduct(null);
        setRefresh((value) => value + 1);
      }} />}
    </div>
  );
}
