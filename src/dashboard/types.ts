export type ShiftNumber = "1" | "2" | "3";
export type ShiftFilter = "ALL" | ShiftNumber;
export type StatusFilter =
  | "ALL"
  | "RUNNING"
  | "ATTENTION"
  | "STOPPED"
  | "IDLE"
  | "OFFLINE"
  | "NO_IOT"
  | "INACTIVE";

export type MachineCardStatus = Exclude<StatusFilter, "ALL" | "ATTENTION">;

export interface SensorReading {
  actual: number;
  setpoint: number;
  warnDev: number;
  critDev: number;
}

export interface DashboardSensors {
  oilTemp?: SensorReading | null;
  barrelTemp?: SensorReading | null;
  hrTemp?: SensorReading | null;
  coolingFlow?: SensorReading | null;
}

export interface DashboardLevel1Meta {
  todayDate: string;
  yesterdayDate: string;
  currentShift: string;
  serverNow: string;
  syncIntervalSec: number;
}

export interface DashboardMachine {
  machineId: number;
  code: string;
  lineCode: string;
  plant: string;
  brand: string;
  isActive: boolean;
  hasIot: boolean;
}

export interface DashboardSchedulePdo {
  pdoId: string | null;
  machineId: number;
  date: string;
  shift: string;
  hasActivePdo: boolean;
  product: string | null;
  cavity: number;
  targetQty: number;
  elapsedTargetQty: number;
  targetCycleTimeSec: number | null;
  plannedMinutes: number;
  nextWo: string | null;
}

export interface DashboardTelemetryShift {
  machineId: number;
  date: string;
  shift: string;
  sourceTimestamp: string | null;
  isRunning: number;
  outputPcs: number;
  shotCount: number;
  cycleTimeAvgSec: number | null;
  runMinutes: number;
  downtimeMinutes: number;
  energyKwh: number;
  livePowerKw: number | null;
  sensors: DashboardSensors | null;
}

export interface DashboardAlarmLog {
  alarmId: string;
  machineId: number;
  date: string;
  shift: string;
  severity: "CRITICAL" | "WARNING" | string;
  message: string;
  status: string;
  startedAt: string | null;
}

export interface DashboardQcRecord {
  machineId: number;
  date: string;
  shift: string;
  qcStatus?: string;
  rejectQty?: number;
}

export interface DashboardLevel1Response {
  meta: DashboardLevel1Meta;
  machines: DashboardMachine[];
  schedules_pdo: DashboardSchedulePdo[];
  telemetry_shift: DashboardTelemetryShift[];
  alarm_logs: DashboardAlarmLog[];
  qc_records: DashboardQcRecord[];
}

export interface EvaluatedSummary {
  oeePct: number | null;
  outputActual: number;
  outputTarget: number;
  outputElapsedTarget: number;
  achievementPct: number | null;
  paceAchievementPct: number | null;
  isOngoingView: boolean;
  runningCount: number;
  totalActiveMachines: number;
  noIotCount: number;
  inactiveCount: number;
  runningUtilPct: number;
  downtimeMin: number;
  rejectRatePct: number | null;
  isQualityEstimated: boolean;
  activeAlarms: number;
  energyKwh: number;
  energyPer1kPcs: number | null;
  lastSyncAt: string;
  isSyncStale: boolean;
}

export interface EvaluatedMachineCard {
  machineId: number;
  code: string;
  lineCode: string;
  plant: string;
  brand: string;
  status: MachineCardStatus;
  isMaintenance: boolean;
  product: string | null;
  targetQty: number | null;
  elapsedTargetQty: number | null;
  isPaceAch: boolean;
  nextWo: string | null;
  output: number | null;
  achievementPct: number | null;
  cycleTimeSec: number | null;
  healthScore: number | null;
  topAlert: { severity: string; message: string } | null;
}

export interface EvaluatedDashboard {
  summary: EvaluatedSummary;
  cards: EvaluatedMachineCard[];
}

export type CockpitRange = "shift" | "24h";
export type CockpitStatus = "RUNNING" | "STOPPED" | "MAINT" | "OFFLINE";
export type TimelineStatus = "RUNNING" | "ALARM" | "IDLE" | "CHANGEOVER" | "OFFLINE";

export interface DashboardLevel2Response {
  meta: {
    machineId: number;
    code: string;
    lineCode: string;
    brand: string;
    status: CockpitStatus;
    product: string;
    moNumber: string;
    operator: string;
    runningSince: string;
    rangeMode: CockpitRange;
    date: string;
    shift: string;
    lastSync: string;
  };
  kpi: {
    outputPcs: number;
    targetQty: number;
    elapsedTargetQty: number;
    achievementPct: number | null;
    cycleTimeSec: number | null;
    targetCycleTimeSec: number | null;
    ctDevPct: number | null;
    oeePct: number | null;
    oeeSparkline: number[];
    downtimeMin: number;
    downtimeEvents: number;
    rejectRatePct: number | null;
    rejectPcs: number | null;
  };
  oeeBreakdown: {
    oeePct: number | null;
    availabilityPct: number;
    performancePct: number;
    qualityPct: number;
    isQualityEstimated: boolean;
    runMinutes: number;
    plannedMinutes: number;
    downtimeMin: number;
    shots: number;
    cavity: number;
    actualCt: number | null;
    targetCt: number | null;
  };
  downtimeBreakdown: Array<{
    key: string;
    label: string;
    minutes: number;
    events: number;
    color: string;
    pct: number;
  }>;
  timeline: {
    startLabel: string;
    midLabel: string;
    endLabel: string;
    segments: Array<{
      status: TimelineStatus;
      startMs: number;
      endMs: number;
      startLabel: string;
      endLabel: string;
      minutes: number;
    }>;
  };
  health: {
    score: number | null;
    oilTemp: { actual: number; setpoint: number } | null;
    barrelTemp: { zone: string; actual: number; setpoint: number; dev: number } | null;
    hrTemp: { zone: string; actual: number; setpoint: number; dev: number } | null;
    cavityFlow: { actual: number; setpoint: number | null } | null;
    coreFlow: { actual: number; setpoint: number | null } | null;
    cycleStabilitySec: number | null;
    energyKwh: number | null;
    energyPer1kPcs: number | null;
    livePowerKw: number | null;
  };
  activeEvents: Array<{
    type: "ALARM" | "RESOLVED" | "INFO";
    title: string;
    startedAt: string;
    status: string;
  }>;
}

export type MonitorTheme = "light" | "dark";

export interface MonitorDashboardOption {
  key: string;
  label: string;
  description: string;
}

export interface MonitorCatalog {
  dashboards: MonitorDashboardOption[];
  plants: string[];
}

export interface MonitorDisplay {
  id: number;
  code: string;
  name: string;
  dashboardKey: string;
  plant: string;
  theme: MonitorTheme;
  isActive: boolean;
  createdBy?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface MonitorDisplayUpsert {
  name?: string;
  dashboardKey: string;
  plant: string;
  theme: MonitorTheme;
  isActive: boolean;
}

export interface PublicMonitorPayload {
  display: {
    code: string;
    name: string;
    dashboardKey: string;
    plant: string;
    theme: MonitorTheme;
    refreshIntervalSec: number;
  };
  data: DashboardLevel1Response;
}
