import './ui-setup.mjs';
import React from 'react';
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { ScheduleDetailDrawer } from '../src/components/ScheduleDetailDrawer';
import { ScheduleGrid } from '../src/components/ScheduleGrid';
import { SetupGroupEditor } from '../src/components/SetupGroupEditor';
import { JobStatus } from '../src/types';
import { MaintenanceType } from '../src/types';
import type { ScheduleJob, Machine } from '../src/types';
import { wibStartOfDay, addWibDays } from '../src/utils/dateFormat';
import { setLanguage } from '../src/i18n';

setLanguage('en-US');
afterEach(cleanup);
globalThis.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof IntersectionObserver;
window.scrollTo = () => {};
const machine: Machine = { id: '1', lineCode: 'TEST', name: 'Test', machineType: 'Test', warehouseCode: '', isActive: true,
  hasSchedule: true, bannedItems: [], dedicatedItems: [], createdAt: '', updatedAt: '' };
const job: ScheduleJob = { id: '1', machineId: '1', productName: 'Completed product', qty: 10,
  startAt: '2026-01-01T08:00:00+07:00', endAt: '2026-01-01T10:00:00+07:00', deliveryDate: '2026-01-02',
  status: JobStatus.ProductionComplete, isLocked: true };

for (const status of [JobStatus.ProductionComplete, JobStatus.ProductionProgress, JobStatus.Open]) {
  test(`Drawer can save ${status} while preserving the manual lock`, async () => {
    globalThis.fetch = async () => new Response(JSON.stringify({ success: true, data: [] }), { status: 200 });
    let saved: unknown;
    const current = { ...job, status, isLocked: status === JobStatus.Open };
    render(<ScheduleDetailDrawer job={current} machine={machine} onClose={() => {}}
      onSave={value => { saved = value; return true; }} access={{ editSchedule: true, correctiveMaintenance: false }} />);
    const edit = screen.getByRole('button', { name: "Edit schedule" });
    assert.equal((edit as HTMLButtonElement).disabled, false);
    fireEvent.click(edit);
    const dates = document.querySelectorAll('input[type="date"]');
    fireEvent.change(dates[0], { target: { value: '2026-01-03' } });
    fireEvent.change(dates[1], { target: { value: '2026-01-03' } });
    fireEvent.click(screen.getByRole('button', { name: "Save", exact: true }));
    await waitFor(() => assert.deepEqual(saved, { isLocked: current.isLocked,
      startAt: '2026-01-03T08:00:00+07:00', endAt: '2026-01-03T10:00:00+07:00' }));
  });
}

test('Editing only the end preserves the original start seconds', async () => {
  let saved: any;
  const precise = { ...job, startAt: '2026-01-01T08:00:23+07:00', endAt: '2026-01-01T10:00:47+07:00' };
  render(<ScheduleDetailDrawer job={precise} onClose={() => {}} onSave={value => { saved = value; return true; }} />);
  fireEvent.click(screen.getByRole('button', { name: "Edit schedule" }));
  fireEvent.change(document.querySelectorAll('input[type="time"]')[1], { target: { value: '11:00' } });
  fireEvent.click(screen.getByRole('button', { name: "Save", exact: true }));
  await waitFor(() => assert.equal(saved?.startAt, precise.startAt));
});

test('Move group accepts a completed setup and a past destination', async () => {
  let saved: unknown;
  render(<SetupGroupEditor setup={{ id: '10', machineId: '1', type: MaintenanceType.Setup, startAt: '2026-01-01T07:00:00+07:00', endAt: '2026-01-01T08:00:00+07:00', scheduleType: "One Time" }}
    machines={[machine]} onSave={async value => { saved = value; return true; }} />);
  fireEvent.click(screen.getByText("Move group", { selector: 'summary' }));
  fireEvent.change(document.querySelector('input[type="date"]')!, { target: { value: '2026-01-02' } });
  const save = screen.getByRole('button', { name: "Move group" });
  assert.equal((save as HTMLButtonElement).disabled, false);
  fireEvent.click(save);
  await waitFor(() => assert.ok(saved));
});

test('Dragging a block that starts before this week preserves the intended one-day shift', () => {
  const weekStart = addWibDays(wibStartOfDay(new Date(job.startAt)), 2);
  const longJob = { ...job, endAt: '2026-01-07T10:00:00+07:00' };
  const movements: unknown[] = [];
  render(<ScheduleGrid machines={[machine]} jobs={[longJob]} maintenanceWindows={[]}
    weekStart={weekStart} weekEnd={addWibDays(weekStart, 7)} onWeekOffsetChange={() => {}}
    onJobMoved={(...args) => movements.push(args)} />);
  const block = screen.getByTestId('schedule-job-1');
  Object.defineProperty(block.parentElement, 'clientWidth', { configurable: true, value: 700 });
  document.elementFromPoint = () => block;
  const down = new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 100, clientY: 100 });
  Object.defineProperty(down, 'isPrimary', { value: true });
  fireEvent(block, down);
  fireEvent(window, new MouseEvent('pointermove', { clientX: 200, clientY: 100 }));
  fireEvent(window, new MouseEvent('pointerup', { clientX: 200, clientY: 100 }));
  assert.deepEqual(movements, [['1', '1', addWibDays(new Date(job.startAt), 1)]]);
});

test('Schedule edit still follows the existing permission', () => {
  render(<ScheduleDetailDrawer job={job} onClose={() => {}} access={{ editSchedule: false, correctiveMaintenance: false }} />);
  assert.equal(screen.queryByRole('button', { name: "Edit schedule" }), null);
});

for (const status of [JobStatus.ProductionComplete, JobStatus.ProductionProgress, JobStatus.Open]) {
  test(`Locked ${status} can be dragged as a schedule group`, () => {
    const weekStart = wibStartOfDay(new Date(job.startAt));
    const movements: unknown[] = [];
    render(<ScheduleGrid machines={[machine]} jobs={[{ ...job, status }]} maintenanceWindows={[]}
      weekStart={weekStart} weekEnd={addWibDays(weekStart, 7)} onWeekOffsetChange={() => {}}
      onJobMoved={(...args) => movements.push(args)} />);
    const block = screen.getByTestId('schedule-job-1');
    Object.defineProperty(block.parentElement, 'clientWidth', { configurable: true, value: 700 });
    document.elementFromPoint = () => block;
    const down = new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 100, clientY: 100 });
    Object.defineProperty(down, 'isPrimary', { value: true });
    fireEvent(block, down);
    fireEvent(window, new MouseEvent('pointermove', { clientX: 200, clientY: 100 }));
    fireEvent(window, new MouseEvent('pointerup', { clientX: 200, clientY: 100 }));
    assert.deepEqual(movements, [['1', '1', addWibDays(new Date(job.startAt), 1)]]);
  });
}
