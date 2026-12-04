export const OrderSourceType = {
  SoPaid: "SO_Paid",
  ScUnpaid: "SC_Unpaid",
  PiUnpaid: "PI_Unpaid",
  ManualRequest: "MR_Unpaid",
  ManualForecast: "MF_Unpaid",
} as const;
export type OrderSourceType = (typeof OrderSourceType)[keyof typeof OrderSourceType];

export interface OrderLineItem {
  id: string;
  itemCode?: string;
  description: string;
  qty: number;
  shipDate?: string;
  deliveryDate?: string;
  importedAt?: string;
}

export interface Order {
  id: string;
  sourceType: OrderSourceType;
  orderNo: string;

  poDate: string;
  customerName: string;
  customerPoNo: string;
  shipDate: string;
  deliveryDate: string;
  orderDate?: string;
  items: OrderLineItem[];
  createdAt: string;
  updatedAt: string;
}

export type OrderDraft = Omit<Order, "id" | "createdAt" | "updatedAt">;

export interface Machine {
  id: string;
  lineCode: string;
  name: string;
  machineType: string;
  warehouseCode: string;
  cavity?: number;
  hasSchedule: boolean;
  isActive: boolean;
  bannedItems: string[];
  dedicatedItems: string[];
  createdAt: string;
  updatedAt: string;
}

export type MachineDraft = Omit<Machine, "id" | "cavity" | "hasSchedule" | "createdAt" | "updatedAt">;

export interface WarehouseOption {
  code: string;
  name: string;
}

export interface HotRunner {
  id: number;
  cavity: number;
  machine: string;
  location: string;
  warehouseCode: string;
  machineCodes: string[];
  stock: number;
  damagedQty: number;
  inUse: number;
  available: number;
}

export type HotRunnerDraft = Pick<HotRunner, "machine" | "warehouseCode" | "cavity" | "stock" | "damagedQty">;

export interface Preform {
  id: number;
  name: string;
  code: string;
  location: string;
  warehouseCode: string;
  qty: number;
  damagedQty: number;
  inUse: number;
  available: number;
  setCount: number;
}

export type PreformDraft = Pick<Preform, "name" | "warehouseCode" | "qty" | "damagedQty">;

export interface Neck {
  id: number;
  code: string;
  diameter: string | null;
  type: string | null;
  location: string;
  warehouseCode: string;
  qty: number;
  damagedQty: number;
  inUse: number;
  available: number;
  setCount: number;
}

export type NeckDraft = Pick<Neck, "diameter" | "type" | "warehouseCode" | "qty" | "damagedQty">;

export interface PreformSet {
  id: number;
  name: string;
  preformId: number;
  preformCode: string;
  neckId: number;
  neckCode: string;
  neckType: string | null;
  hotRunnerId: number;
  machine: string;
  cavity: number;
  station: number;
  neckNeeded: number;
  neckStock: number;
  neckUsable: number;
  isNeckEnough: boolean;
}

export type PreformSetDraft = Pick<PreformSet, "preformId" | "neckId" | "hotRunnerId">;

export interface MachineStation {
  machine: string;
  station: number;
}

export const MaintenanceType = {
  Preventive: "Preventive Maintenance",
  Corrective: "Corrective Maintenance",
  Setup: "Setup Maintenance",
  Trial: "Trial Maintenance",
} as const;
export type MaintenanceType = (typeof MaintenanceType)[keyof typeof MaintenanceType];
export const maintenanceTypeLabel = (type: MaintenanceType) =>
  type === MaintenanceType.Setup ? "Setup" : type === MaintenanceType.Trial ? "Trial" : type;

export interface MaintenanceWindow {
  id: string;
  machineId: string;
  affectedScheduleId?: string;
  setupPercentage?: string;
  startAt: string;
  endAt: string;
  type: MaintenanceType;
  reason?: string;
  scheduleType: "One Time" | "Recurring";
  repeatType?: "Weekly" | "Monthly";
  repeatValue?: string;
}

export type MaintenanceWindowDraft = Omit<MaintenanceWindow, "id">;

export const JobStatus = {
  Open: "Open",
  ProductionProgress: "Production Progress",
  ProductionComplete: "Production Complete",
  ProductionPending: "Production Pending",
} as const;
export type JobStatus = (typeof JobStatus)[keyof typeof JobStatus];

export interface ScheduleJob {
  id: string;
  machineId: string;
  isLocked: boolean;
  issue?: string | null;
  productName: string;
  preform?: string;
  cavity?: number;
  qty: number;
  startAt: string;
  endAt: string;
  deliveryDate: string;
  sourceOrderRefs?: string;
  status: JobStatus;
  setupMaintenanceId?: string;
  blockingMaintenanceId?: string;
  blockingMaintenanceReason?: string;
  customerName?: string;
  bufferId?: number;
  profile?: string;
  itemCode?: string;
  shift?: string;
  internalDate?: string;
  externalDate?: string;
  ship1Date?: string;
  ship2Date?: string;
  finalDeliveryDate?: string;
}

export type ScheduleJobDraft = Omit<ScheduleJob, "id">;
