import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { NoAccess } from "../components/RouteGuards";
import { usePermissions, type ModuleKey } from "../auth/permissions";
import { HotRunnerPanel } from "./HotRunnerPage";
import { NeckPanel } from "./bottle/NeckPanel";
import { PreformPanel } from "./bottle/PreformPanel";
import { PreformSetPanel } from "./bottle/PreformSetPanel";
import { ProductDataPanel } from "./bottle/ProductDataPanel";
import * as ui from "../ui/classNames";
import { t, useLanguage } from "../i18n";

type ProductView = "products" | "mappings" | "configurations";
type SetupView = "preform" | "neck" | "hot-runner" | "preform-set";

const productViews: ReadonlyArray<{ key: ProductView; label: string; module: ModuleKey }> = [
  { key: "products", label: "Products", module: "bottle" },
  { key: "mappings", label: "Order names", module: "bottle" },
  { key: "configurations", label: "Production settings", module: "bottle" },
];

const setupViews: ReadonlyArray<{ key: SetupView; label: string; module: ModuleKey }> = [
  { key: "preform", label: "Preform", module: "bottle" },
  { key: "neck", label: "Neck", module: "bottle" },
  { key: "hot-runner", label: "Hot Runner", module: "hot-runner" },
  { key: "preform-set", label: "Preform Set", module: "bottle" },
];

export function BottlePage() {
  useLanguage();
  const { can } = usePermissions();
  const location = useLocation();
  const navigate = useNavigate();
  const section = location.pathname.split("/")[2];
  const view = new URLSearchParams(location.search).get("view");
  const legacySetup = setupViews.find((item) => item.key === section);

  if (section === "mappings" || section === "configurations")
    return <Navigate to={`/bottle/products?view=${section}`} replace />;
  if (legacySetup) return <Navigate to={`/bottle/setup?view=${section}`} replace />;
  if (!section) {
    const legacy = new URLSearchParams(location.search).get("tab");
    const target = productViews.find((item) => item.key === legacy) ? "products" : setupViews.find((item) => item.key === legacy) ? "setup" : can("bottle", "view") ? "products" : "setup";
    return <Navigate to={`/bottle/${target}${legacy ? `?view=${legacy}` : ""}`} replace />;
  }
  if (section !== "products" && section !== "setup") return <NoAccess title={t("Page not found")} message={t("This ISBM page is not available.")} />;
  const isProduct = section === "products";
  const visible = (isProduct ? productViews : setupViews).filter((item) => can(item.module, "view"));
  if (!visible.length) return <NoAccess title={t("No access to ISBM")} message={t("Your role does not include this ISBM page.")} />;
  const active = visible.find((item) => item.key === view) ?? visible[0];

  const navigation = <div className="mb-3.5 flex flex-wrap items-center gap-2.5">
    <div className={ui.segmentedWrap} role="tablist" aria-label={isProduct ? "Product master sections" : "ISBM setup sections"}>
      {visible.map((item) => <button key={item.key} type="button" role="tab" aria-selected={active.key === item.key} onClick={() => navigate(`/bottle/${section}?view=${item.key}`)} className={`${ui.segmentedBtn} ${active.key === item.key ? ui.segmentedBtnActive : "hover:bg-slate-50"}`}>{t(item.label)}</button>)}
    </div>
  </div>;

  return isProduct ? <ProductDataPanel key={active.key} kind={active.key as ProductView} navigation={navigation} /> : active.key === "neck" ? <NeckPanel navigation={navigation} /> : active.key === "hot-runner" ? <HotRunnerPanel navigation={navigation} /> : active.key === "preform-set" ? <PreformSetPanel navigation={navigation} /> : <PreformPanel navigation={navigation} />;
}
