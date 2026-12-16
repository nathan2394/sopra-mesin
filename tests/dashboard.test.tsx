import "./ui-setup.mjs";
import React from "react";
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { evaluateDashboard } from "../src/dashboard/evaluate";
import type {
  DashboardLevel1Response,
  DashboardLevel2Response,
  MonitorCatalog,
  MonitorDisplay,
  PublicMonitorPayload,
} from "../src/dashboard/types";
import { setLanguage } from "../src/i18n";
import { CommandCenterPage } from "../src/pages/dashboard/CommandCenterPage";
import { MachineCockpitPage } from "../src/pages/dashboard/MachineCockpitPage";
import { PublicMonitorPage } from "../src/pages/dashboard/PublicMonitorPage";
import { MonitorDisplaysPage } from "../src/pages/MonitorDisplaysPage";
import { generateQrMatrix, generateQrSvg } from "../src/utils/qrCode";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

function sampleLevel1(): DashboardLevel1Response {
  return {
    meta: {
      todayDate: "2026-12-15",
      yesterdayDate: "2026-12-14",
      currentShift: "1",
      serverNow: "2026-12-15T10:20:00+07:00",
      syncIntervalSec: 180,
    },
    machines: [
      { machineId: 1, code: "P1-AK-1 (250-1)", lineCode: "P1-AK-1", plant: "P1", brand: "AOKI", isActive: true, hasIot: true },
      { machineId: 2, code: "P1-AK-2 (250-2)", lineCode: "P1-AK-2", plant: "P1", brand: "AOKI", isActive: true, hasIot: true },
      { machineId: 3, code: "P1-AK-3 (250-3)", lineCode: "P1-AK-3", plant: "P1", brand: "AOKI", isActive: true, hasIot: false },
      { machineId: 4, code: "P1-AK-4 (250-4)", lineCode: "P1-AK-4", plant: "P1", brand: "AOKI", isActive: false, hasIot: false },
    ],
    schedules_pdo: [
      {
        pdoId: "SCH-10",
        machineId: 1,
        date: "2026-12-15",
        shift: "1",
        hasActivePdo: true,
        product: "Coco 250 ml",
        cavity: 6,
        targetQty: 8640,
        elapsedTargetQty: 3600,
        targetCycleTimeSec: 19.16,
        plannedMinutes: 200,
        nextWo: "WO-101 • Bottle 500 ml (15:00)",
      },
      {
        pdoId: null,
        machineId: 3,
        date: "2026-12-15",
        shift: "1",
        hasActivePdo: false,
        product: "Manual Bottle",
        cavity: 4,
        targetQty: 4000,
        elapsedTargetQty: 1600,
        targetCycleTimeSec: null,
        plannedMinutes: 200,
        nextWo: null,
      },
    ],
    telemetry_shift: [
      {
        machineId: 1,
        date: "2026-12-15",
        shift: "1",
        sourceTimestamp: "2026-12-15T03:18:00.000Z",
        isRunning: 1,
        outputPcs: 4200,
        shotCount: 700,
        cycleTimeAvgSec: 15.2,
        runMinutes: 190,
        downtimeMinutes: 10,
        energyKwh: 42.0,
        livePowerKw: 12.5,
        sensors: {
          oilTemp: { actual: 42, setpoint: 45, warnDev: 3, critDev: 6 },
          barrelTemp: { actual: 280, setpoint: 275, warnDev: 3, critDev: 7 },
          hrTemp: { actual: 300, setpoint: 300, warnDev: 3, critDev: 7 },
        },
      },
      {
        machineId: 2,
        date: "2026-12-15",
        shift: "1",
        sourceTimestamp: "2026-12-15T03:18:00.000Z",
        isRunning: 0,
        outputPcs: 0,
        shotCount: 0,
        cycleTimeAvgSec: null,
        runMinutes: 0,
        downtimeMinutes: 0,
        energyKwh: 0,
        livePowerKw: 0,
        sensors: null,
      },
    ],
    alarm_logs: [
      {
        alarmId: "PLC-2-1",
        machineId: 2,
        date: "2026-12-15",
        shift: "1",
        severity: "CRITICAL",
        message: "8.7 SAFETY FRAME INTERIOR DANGEROUS",
        status: "OPEN",
        startedAt: "2026-12-15T03:17:00.000Z",
      },
    ],
    qc_records: [],
  };
}

function sampleLevel2(): DashboardLevel2Response {
  return {
    meta: {
      machineId: 1,
      code: "P1-AK-1 (250-1)",
      lineCode: "P1-AK-1",
      brand: "AOKI",
      status: "RUNNING",
      product: "Coco 250 ml",
      moNumber: "WO-10134",
      operator: "—",
      runningSince: "07:00",
      rangeMode: "shift",
      date: "2026-12-15",
      shift: "1",
      lastSync: "10:18 WIB",
    },
    kpi: {
      outputPcs: 4344,
      targetQty: 8642,
      elapsedTargetQty: 3431,
      achievementPct: 126.6,
      cycleTimeSec: 15.18,
      targetCycleTimeSec: 19.16,
      ctDevPct: -20.8,
      oeePct: 99.0,
      oeeSparkline: [100, 100, 95],
      downtimeMin: 6,
      downtimeEvents: 3,
      rejectRatePct: null,
      rejectPcs: null,
    },
    oeeBreakdown: {
      oeePct: 99.0,
      availabilityPct: 99.0,
      performancePct: 100.0,
      qualityPct: 100.0,
      isQualityEstimated: true,
      runMinutes: 189,
      plannedMinutes: 195,
      downtimeMin: 6,
      shots: 724,
      cavity: 6,
      actualCt: 15.18,
      targetCt: 19.16,
    },
    downtimeBreakdown: [
      { key: "MICROSTOP", label: "Micro-stop (< 5 min)", minutes: 6, events: 3, color: "#a855f7", pct: 100.0 },
    ],
    timeline: {
      startLabel: "07:00",
      midLabel: "08:35",
      endLabel: "NOW",
      segments: [
        { status: "RUNNING", startMs: 1, endMs: 2, startLabel: "07:00", endLabel: "10:00", minutes: 180 },
      ],
    },
    health: {
      score: 100,
      oilTemp: { actual: 36.0, setpoint: 45.0 },
      barrelTemp: { zone: "BarrelFront", actual: 282.0, setpoint: 285.0, dev: 3.0 },
      hrTemp: { zone: "HR2", actual: 297.0, setpoint: 300.0, dev: 3.0 },
      cavityFlow: { actual: 34.0, setpoint: null },
      coreFlow: { actual: 61.0, setpoint: null },
      cycleStabilitySec: 0.29,
      energyKwh: 18.4,
      energyPer1kPcs: 4.24,
      livePowerKw: 12.8,
    },
    activeEvents: [
      { type: "ALARM", title: "4.7 3010 BLOW CORE UP SQ", startedAt: "10:09", status: "Active" },
    ],
  };
}

test("evaluateDashboard calculates KPIs excluding NO_IOT and INACTIVE machines", () => {
  const result = evaluateDashboard(sampleLevel1(), "2026-12-15", "ALL", "1");
  assert.equal(result.summary.totalActiveMachines, 2);
  assert.equal(result.summary.runningCount, 1);
  assert.equal(result.summary.noIotCount, 1);
  assert.equal(result.summary.inactiveCount, 1);
  assert.equal(result.summary.outputActual, 4200);
  assert.equal(result.summary.activeAlarms, 1);
  assert.equal(result.summary.isSyncStale, false);

  const attentionCard = result.cards.find((c) => c.machineId === 1)!;
  assert.equal(attentionCard.status, "RUNNING");
  assert.equal(attentionCard.healthScore, 81);

  const stoppedCard = result.cards.find((c) => c.machineId === 2)!;
  assert.equal(stoppedCard.status, "STOPPED");
});

test("CommandCenterPage filters machine cards and navigates to Level 2 Cockpit on active IoT card click", async () => {
  setLanguage("en-US");
  const l1 = sampleLevel1();
  const l2 = sampleLevel2();
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.includes("/dashboard/machines/1")) {
      return new Response(JSON.stringify({ success: true, data: l2 }), { status: 200 });
    }
    return new Response(JSON.stringify({ success: true, data: l1 }), { status: 200 });
  };

  render(
    <MemoryRouter initialEntries={["/"]}>
      <Routes>
        <Route path="/" element={<CommandCenterPage />} />
        <Route path="/dashboard/machines/:machineId" element={<MachineCockpitPage />} />
      </Routes>
    </MemoryRouter>,
  );

  await waitFor(() => assert.ok(screen.getByText("P1-AK-1 (250-1)")));
  assert.ok(screen.getByText("P1-AK-2 (250-2)"));
  assert.ok(screen.getByText("P1-AK-3 (250-3)"));
  assert.ok(screen.getByText("P1-AK-4 (250-4)"));

  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Stopped" }));
  assert.equal(screen.queryByText("P1-AK-1 (250-1)"), null);
  assert.ok(screen.getByText("P1-AK-2 (250-2)"));

  await user.click(screen.getByRole("button", { name: "All" }));
  await user.click(screen.getByRole("button", { name: /P1-AK-1 \(250-1\)/ }));

  await waitFor(() => assert.ok(screen.getByText("Machine Cockpit")));
  assert.ok(screen.getByText("WO-10134"));
});

test("MachineCockpitPage renders breakdown modals on KPI card clicks", async () => {
  setLanguage("en-US");
  const l2 = sampleLevel2();
  globalThis.fetch = async () => new Response(JSON.stringify({ success: true, data: l2 }), { status: 200 });

  render(
    <MemoryRouter initialEntries={["/dashboard/machines/1?date=2026-12-15&shift=1"]}>
      <Routes>
        <Route path="/dashboard/machines/:machineId" element={<MachineCockpitPage />} />
      </Routes>
    </MemoryRouter>,
  );

  await waitFor(() => assert.ok(screen.getByText("4,344")));
  assert.ok(screen.getByText("4.7 3010 BLOW CORE UP SQ"));

  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: /OEE/i }));
  assert.ok(screen.getByRole("dialog"));
  assert.ok(screen.getByText("OEE Breakdown (A × P × Q)"));
  await user.click(screen.getByRole("button", { name: "Close" }));
  await waitFor(() => assert.equal(screen.queryByRole("dialog"), null));

  await user.click(screen.getByRole("button", { name: /DOWNTIME/i }));
  assert.ok(screen.getByRole("dialog"));
  assert.ok(screen.getByText("Micro-stop (< 5 min)"));
});

test("generateQrMatrix and generateQrSvg produce valid ISO QR code with finder patterns", () => {
  const url = "https://mesin.sopra.co.id/monitor/AbCd1234EfGh5678";
  const matrix = generateQrMatrix(url);
  assert.ok(matrix.length >= 21 && matrix.length % 2 === 1);
  assert.equal(matrix.length, matrix[0].length);
  // Top-left 7x7 finder outer ring and center 3x3
  assert.equal(matrix[0][0], true);
  assert.equal(matrix[1][1], false);
  assert.equal(matrix[3][3], true);
  // Top-right 7x7 finder corner
  assert.equal(matrix[0][matrix.length - 1], true);
  // Bottom-left 7x7 finder corner
  assert.equal(matrix[matrix.length - 1][0], true);

  const svg = generateQrSvg(url, 220);
  assert.ok(svg.startsWith("<svg "));
  assert.ok(svg.includes('width="220"'));
  assert.ok(svg.includes("<path "));
});

test("PublicMonitorPage renders dark TV wallboard anonymously without filters and shows unavailable on 404", async () => {
  setLanguage("en-US");
  const l1 = sampleLevel1();
  const payload: PublicMonitorPayload = {
    display: {
      code: "TV_P1_CODE",
      name: "TV Plant 1",
      dashboardKey: "command-center",
      plant: "P1",
      theme: "dark",
      refreshIntervalSec: 30,
    },
    data: l1,
  };

  let sentAuth = false;
  let fullscreenRequested = false;
  document.documentElement.requestFullscreen = async () => {
    fullscreenRequested = true;
  };
  globalThis.fetch = async (_input, init) => {
    const headers = (init?.headers ?? {}) as Record<string, string>;
    if (headers.Authorization) sentAuth = true;
    return new Response(JSON.stringify({ success: true, data: payload }), { status: 200 });
  };

  render(
    <MemoryRouter initialEntries={["/monitor/TV_P1_CODE"]}>
      <Routes>
        <Route path="/monitor/:code" element={<PublicMonitorPage />} />
      </Routes>
    </MemoryRouter>,
  );

  await waitFor(() => assert.ok(screen.getByText("TV Plant 1")));
  assert.equal(sentAuth, false);
  assert.equal(fullscreenRequested, true);
  assert.ok(screen.getByText("Plant P1"));
  assert.ok(screen.getByRole("button", { name: "Fullscreen" }));
  assert.equal(screen.queryByPlaceholderText("Search machine / product..."), null);
  assert.equal(screen.queryByText("Open Cockpit →"), null);
  cleanup();

  globalThis.fetch = async () => new Response(JSON.stringify({ success: false }), { status: 404 });
  render(
    <MemoryRouter initialEntries={["/monitor/REVOKED"]}>
      <Routes>
        <Route path="/monitor/:code" element={<PublicMonitorPage />} />
      </Routes>
    </MemoryRouter>,
  );
  await waitFor(() => assert.ok(screen.getByText("Monitor display unavailable")));
});

test("MonitorDisplaysPage creates link and opens Share & QR modal", async () => {
  setLanguage("en-US");
  const catalog: MonitorCatalog = {
    dashboards: [{ key: "command-center", label: "Factory Command Center", description: "Live machine overview" }],
    plants: ["ALL", "P1", "P2"],
  };
  const displays: MonitorDisplay[] = [];

  globalThis.fetch = async (input, init) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    if (url.endsWith("/monitor-displays/catalog")) {
      return new Response(JSON.stringify({ success: true, data: catalog }), { status: 200 });
    }
    if (url.endsWith("/monitor-displays") && method === "GET") {
      return new Response(JSON.stringify({ success: true, data: displays }), { status: 200 });
    }
    if (url.endsWith("/monitor-displays") && method === "POST") {
      const body = JSON.parse(String(init?.body ?? "{}")) as { name?: string; dashboardKey: string; plant: string; theme: "light" | "dark" };
      const created: MonitorDisplay = {
        id: 1,
        code: "NEW_TV_CODE_1234",
        name: body.name || "Factory Command Center - Plant P1",
        dashboardKey: body.dashboardKey,
        plant: body.plant,
        theme: body.theme,
        isActive: true,
      };
      displays.push(created);
      return new Response(JSON.stringify({ success: true, data: created }), { status: 200 });
    }
    return new Response(JSON.stringify({ success: true, data: [] }), { status: 200 });
  };

  render(
    <MemoryRouter>
      <MonitorDisplaysPage />
    </MemoryRouter>,
  );

  await waitFor(() => assert.ok(screen.getByRole("button", { name: /New monitor link/ })));
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: /New monitor link/ }));
  await user.type(screen.getByPlaceholderText("e.g. TV Plant 1 - Production Floor"), "Line TV A");
  await user.click(screen.getByRole("button", { name: "Generate link & QR" }));

  await waitFor(() => assert.ok(screen.getByRole("dialog")));
  const shareInput = screen.getByLabelText("Shareable URL") as HTMLInputElement;
  assert.ok(shareInput.value.endsWith("/monitor/NEW_TV_CODE_1234"));
  assert.ok(screen.getByLabelText("Monitor QR code").innerHTML.includes("<svg"));
});

test("CommandCenterPage monitor mode paginates machine cards and switches pages cleanly", async () => {
  setLanguage("en-US");
  const base = sampleLevel1();
  const twelveMachines = Array.from({ length: 12 }, (_, idx) => ({
    machineId: idx + 1,
    code: `P1-AK-${idx + 1} (250-${idx + 1})`,
    lineCode: `P1-AK-${idx + 1}`,
    plant: "P1",
    brand: "AOKI",
    isActive: true,
    hasIot: false,
  }));

  render(
    <MemoryRouter>
      <CommandCenterPage
        mode="monitor"
        theme="dark"
        lockedPlant="P1"
        displayTitle="TV PLANT 1"
        externalData={{ ...base, machines: twelveMachines, schedules_pdo: [], telemetry_shift: [], alarm_logs: [] }}
      />
    </MemoryRouter>,
  );

  assert.ok(screen.getByText("Page 1 / 2"));
  assert.ok(screen.getByText("P1-AK-1 (250-1)"));
  assert.ok(screen.getByText("P1-AK-10 (250-10)"));
  assert.equal(screen.queryByText("P1-AK-11 (250-11)"), null);

  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Page 2" }));
  assert.ok(screen.getByText("Page 2 / 2"));
  assert.ok(screen.getByText("P1-AK-11 (250-11)"));
  assert.ok(screen.getByText("P1-AK-12 (250-12)"));
  assert.equal(screen.queryByText("P1-AK-1 (250-1)"), null);
});
