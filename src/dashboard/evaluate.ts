import type {
  DashboardLevel1Response,
  DashboardSensors,
  EvaluatedDashboard,
  EvaluatedMachineCard,
  MachineCardStatus,
  ShiftFilter,
} from "./types";

export function fmtTimeWIB(isoStr: string | null | undefined): string {
  if (!isoStr) return "—";
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return "—";
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  const hh = String(wib.getUTCHours()).padStart(2, "0");
  const mm = String(wib.getUTCMinutes()).padStart(2, "0");
  const ss = String(wib.getUTCSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss} WIB`;
}

export function calcHealthScore(sensors: DashboardSensors | null | undefined): number | null {
  if (!sensors) return null;
  const weights = { oilTemp: 20, barrelTemp: 30, hrTemp: 30, coolingFlow: 20 } as const;
  let totalWeight = 0;
  let penaltySum = 0;

  if (sensors.oilTemp) {
    totalWeight += weights.oilTemp;
    const over = Math.max(0, sensors.oilTemp.actual - sensors.oilTemp.setpoint);
    const p = over > sensors.oilTemp.critDev ? 1 : over > sensors.oilTemp.warnDev ? 0.5 : 0;
    penaltySum += weights.oilTemp * p;
  }

  for (const key of ["barrelTemp", "hrTemp"] as const) {
    const reading = sensors[key];
    if (!reading) continue;
    totalWeight += weights[key];
    const dev = Math.abs(reading.actual - reading.setpoint);
    const p = dev > reading.critDev ? 1 : dev > reading.warnDev ? 0.5 : 0;
    penaltySum += weights[key] * p;
  }

  if (sensors.coolingFlow && sensors.coolingFlow.setpoint > 0) {
    totalWeight += weights.coolingFlow;
    const pct = (sensors.coolingFlow.actual / sensors.coolingFlow.setpoint) * 100;
    const p = pct < 85 ? 1 : pct < 95 ? 0.5 : 0;
    penaltySum += weights.coolingFlow * p;
  }

  if (totalWeight === 0) return null;
  return Math.max(0, Math.round(100 - (penaltySum / totalWeight) * 100));
}

export function evaluateDashboard(
  db: DashboardLevel1Response,
  date: string,
  plant: string,
  shift: ShiftFilter,
): EvaluatedDashboard {
  const serverNowMs = new Date(db.meta.serverNow).getTime();
  const staleThresholdSec = (db.meta.syncIntervalSec || 180) * 3;
  const isLiveToday = date === db.meta.todayDate;
  const isOngoingView = isLiveToday && (shift === "ALL" || String(shift) === String(db.meta.currentShift));

  const plantMachines = (db.machines ?? []).filter(
    (m) => plant === "ALL" || m.plant === plant,
  );

  const matchFilter = (row: { machineId: number; date: string; shift: string }, machineId: number) =>
    Number(row.machineId) === Number(machineId) &&
    row.date === date &&
    (shift === "ALL" || String(row.shift) === String(shift));

  let sumPlannedMin = 0;
  let sumRunMin = 0;
  let sumIdealRunMin = 0;
  let sumDowntimeMin = 0;
  let sumOutput = 0;
  let sumTarget = 0;
  let sumElapsedTarget = 0;
  let sumReject = 0;
  let sumVerifiedOutput = 0;
  let sumEnergyKwh = 0;
  let runningCount = 0;
  let totalIotActive = 0;
  let noIotCount = 0;
  let inactiveCount = 0;
  let totalOpenCriticalAlarms = 0;
  let hasPendingQc = false;
  let staleMachineCount = 0;
  let latestSyncMs = 0;

  const cards: EvaluatedMachineCard[] = plantMachines.map((m) => {
    if (!m.isActive) {
      inactiveCount++;
      return {
        machineId: m.machineId,
        code: m.code,
        lineCode: m.lineCode || m.code,
        plant: m.plant,
        brand: m.brand,
        status: "INACTIVE",
        isMaintenance: false,
        product: null,
        targetQty: null,
        elapsedTargetQty: null,
        isPaceAch: false,
        nextWo: null,
        output: null,
        achievementPct: null,
        cycleTimeSec: null,
        healthScore: null,
        topAlert: null,
      };
    }

    const pdos = (db.schedules_pdo ?? []).filter((r) => matchFilter(r, m.machineId));
    const refPdoDefault =
      pdos.find((p) => isLiveToday && String(p.shift) === String(db.meta.currentShift)) ??
      pdos[pdos.length - 1] ??
      null;

    if (m.hasIot === false) {
      noIotCount++;
      const nextWoStr = refPdoDefault ? refPdoDefault.nextWo : null;
      const isMaint = typeof nextWoStr === "string" && nextWoStr.startsWith("[");
      const sumSchedTarget = pdos.reduce((acc, p) => acc + (Number(p.targetQty) || 0), 0);
      return {
        machineId: m.machineId,
        code: m.code,
        lineCode: m.lineCode || m.code,
        plant: m.plant,
        brand: m.brand,
        status: "NO_IOT",
        isMaintenance: isMaint,
        product: refPdoDefault ? refPdoDefault.product : null,
        targetQty: sumSchedTarget > 0 ? sumSchedTarget : null,
        elapsedTargetQty: null,
        isPaceAch: false,
        nextWo: nextWoStr,
        output: null,
        achievementPct: null,
        cycleTimeSec: null,
        healthScore: null,
        topAlert: null,
      };
    }

    totalIotActive++;

    const tels = (db.telemetry_shift ?? []).filter((r) => matchFilter(r, m.machineId));
    const qcs = (db.qc_records ?? []).filter((r) => matchFilter(r, m.machineId));
    const openAlarms = (db.alarm_logs ?? []).filter(
      (a) => matchFilter(a, m.machineId) && a.status === "OPEN",
    );

    const refTel =
      tels.find((t) => isLiveToday && String(t.shift) === String(db.meta.currentShift)) ??
      tels[tels.length - 1] ??
      null;
    const refPdo =
      pdos.find((p) => refTel && String(p.shift) === String(refTel.shift)) ??
      refPdoDefault;

    let ageSec = 0;
    if (refTel?.sourceTimestamp) {
      const tsMs = new Date(refTel.sourceTimestamp).getTime();
      if (tsMs > latestSyncMs) latestSyncMs = tsMs;
      ageSec = Math.max(0, (serverNowMs - tsMs) / 1000);
    }
    const isOffline = !refTel || (isLiveToday && ageSec > staleThresholdSec);
    if (isOffline) staleMachineCount++;

    let mOutput = 0;
    let mTarget = 0;
    let mElapsedTarget = 0;
    let mRunMin = 0;
    let mDowntimeMin = 0;
    let mPlannedMin = 0;
    let mEnergy = 0;
    let mWeightedCtNum = 0;
    let mWeightedCtDen = 0;

    for (const p of pdos) {
      const tQty = Number(p.targetQty) || 0;
      const eQty =
        p.elapsedTargetQty !== undefined && p.elapsedTargetQty !== null
          ? Number(p.elapsedTargetQty)
          : tQty;
      mTarget += tQty;
      mElapsedTarget += eQty;
      mPlannedMin += Number(p.plannedMinutes) || 0;
    }

    for (const t of tels) {
      const p = pdos.find((x) => String(x.shift) === String(t.shift));
      const q = qcs.find((x) => String(x.shift) === String(t.shift));
      const cavity = p ? Number(p.cavity) || 0 : 0;

      const out =
        t.outputPcs !== undefined && t.outputPcs !== null
          ? Number(t.outputPcs)
          : (Number(t.shotCount) || 0) * cavity;

      mOutput += out;
      mRunMin += Number(t.runMinutes) || 0;
      mDowntimeMin += Number(t.downtimeMinutes) || 0;
      mEnergy += Number(t.energyKwh) || 0;

      if (p?.targetCycleTimeSec && t.shotCount > 0) {
        sumIdealRunMin += (Number(t.shotCount) * Number(p.targetCycleTimeSec)) / 60;
      }

      if (t.cycleTimeAvgSec && t.cycleTimeAvgSec > 0) {
        const weight = t.shotCount > 0 ? Number(t.shotCount) : 1;
        mWeightedCtNum += Number(t.cycleTimeAvgSec) * weight;
        mWeightedCtDen += weight;
      }

      if (q) {
        if (q.qcStatus === "VERIFIED") {
          sumReject += Number(q.rejectQty) || 0;
          sumVerifiedOutput += out;
        } else {
          hasPendingQc = true;
        }
      } else if (out > 0) {
        hasPendingQc = true;
      }
    }

    sumOutput += mOutput;
    sumTarget += mTarget;
    sumElapsedTarget += mElapsedTarget;
    sumRunMin += mRunMin;
    sumDowntimeMin += mDowntimeMin;
    sumPlannedMin += mPlannedMin;
    sumEnergyKwh += mEnergy;

    const criticalAlarms = openAlarms.filter((a) => a.severity === "CRITICAL");
    totalOpenCriticalAlarms += criticalAlarms.length;

    const sortedAlarms = [...openAlarms].sort((a, b) =>
      a.severity === "CRITICAL" ? -1 : b.severity === "CRITICAL" ? 1 : 0,
    );
    let topAlert: { severity: string; message: string } | null = sortedAlarms.length
      ? { severity: sortedAlarms[0].severity, message: sortedAlarms[0].message }
      : null;

    let status: MachineCardStatus = "RUNNING";
    if (isOffline) {
      status = "OFFLINE";
      topAlert = {
        severity: "WARNING",
        message: `No telemetry > ${Math.round(staleThresholdSec / 60)} min`,
      };
    } else if (
      criticalAlarms.length > 0 ||
      (refPdo && refPdo.hasActivePdo && Number(refTel.isRunning) === 0)
    ) {
      status = "STOPPED";
    } else if (Number(refTel.isRunning) === 1) {
      status = "RUNNING";
      runningCount++;
    } else {
      status = "IDLE";
    }

    const nextWoStr = refPdo ? refPdo.nextWo : null;
    const isMaintenance =
      status === "IDLE" &&
      typeof nextWoStr === "string" &&
      nextWoStr.startsWith("[");

    const healthScore = isOffline ? null : calcHealthScore(refTel?.sensors);
    const avgCt = mWeightedCtDen > 0 ? mWeightedCtNum / mWeightedCtDen : null;

    const isPaceAch = isOngoingView && mElapsedTarget > 0 && mElapsedTarget < mTarget;
    const achBase = isOngoingView
      ? (mElapsedTarget > 0 ? mElapsedTarget : null)
      : (mTarget > 0 ? mTarget : null);
    const achPct = achBase ? (mOutput / achBase) * 100 : null;

    return {
      machineId: m.machineId,
      code: m.code,
      lineCode: m.lineCode || m.code,
      plant: m.plant,
      brand: m.brand,
      status,
      isMaintenance,
      product: refPdo?.product ? refPdo.product : (status === "RUNNING" ? "Unscheduled Run" : null),
      targetQty: mTarget > 0 ? mTarget : null,
      elapsedTargetQty: mElapsedTarget > 0 ? mElapsedTarget : null,
      isPaceAch,
      nextWo: nextWoStr,
      output: status === "IDLE" || status === "OFFLINE" ? null : mOutput,
      achievementPct: status === "IDLE" || status === "OFFLINE" ? null : achPct,
      cycleTimeSec: status === "RUNNING" ? avgCt : null,
      healthScore,
      topAlert,
    };
  });

  const availability = sumPlannedMin > 0 ? Math.min(1.0, sumRunMin / sumPlannedMin) : 0;
  const performance = sumRunMin > 0 ? Math.min(1.0, sumIdealRunMin / sumRunMin) : 0;
  const quality =
    sumVerifiedOutput > 0
      ? Math.max(0, (sumVerifiedOutput - sumReject) / sumVerifiedOutput)
      : 1.0;

  const oeePct = sumPlannedMin > 0 && totalIotActive > 0 ? availability * performance * quality * 100 : null;
  const achievementPct = sumTarget > 0 ? (sumOutput / sumTarget) * 100 : null;
  const paceAchievementPct = sumElapsedTarget > 0 ? (sumOutput / sumElapsedTarget) * 100 : null;
  const rejectRatePct = sumVerifiedOutput > 0 ? (sumReject / sumVerifiedOutput) * 100 : null;
  const energyPer1kPcs = sumOutput > 0 && sumEnergyKwh > 0 ? sumEnergyKwh / (sumOutput / 1000) : null;
  const runningUtilPct = totalIotActive > 0 ? Math.round((runningCount / totalIotActive) * 100) : 0;
  const isSyncStale = isLiveToday && totalIotActive > 0 && staleMachineCount === totalIotActive;

  return {
    summary: {
      oeePct,
      outputActual: sumOutput,
      outputTarget: sumTarget,
      outputElapsedTarget: sumElapsedTarget,
      achievementPct,
      paceAchievementPct,
      isOngoingView,
      runningCount,
      totalActiveMachines: totalIotActive,
      noIotCount,
      inactiveCount,
      runningUtilPct,
      downtimeMin: sumDowntimeMin,
      rejectRatePct,
      isQualityEstimated: hasPendingQc,
      activeAlarms: totalOpenCriticalAlarms,
      energyKwh: sumEnergyKwh,
      energyPer1kPcs,
      lastSyncAt: latestSyncMs ? fmtTimeWIB(new Date(latestSyncMs).toISOString()) : "—",
      isSyncStale,
    },
    cards,
  };
}

export function isAttentionCard(card: EvaluatedMachineCard): boolean {
  return (
    card.status === "RUNNING" &&
    ((card.topAlert !== null && card.topAlert.severity === "WARNING") ||
      (card.healthScore !== null && card.healthScore < 80))
  );
}
