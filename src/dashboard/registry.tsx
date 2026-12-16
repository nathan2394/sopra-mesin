import type { ReactNode } from "react";
import { CommandCenterPage } from "../pages/dashboard/CommandCenterPage";
import type { PublicMonitorPayload } from "./types";

export interface MonitorRenderContext {
  payload: PublicMonitorPayload;
  loading: boolean;
  error: string | null;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}

export const MONITOR_DASHBOARDS: Record<string, (ctx: MonitorRenderContext) => ReactNode> = {
  "command-center": ({ payload, loading, error, isFullscreen, onToggleFullscreen }) => (
    <CommandCenterPage
      mode="monitor"
      theme={payload.display.theme}
      lockedPlant={payload.display.plant}
      displayTitle={payload.display.name}
      externalData={payload.data}
      externalLoading={loading}
      externalError={error}
      isFullscreen={isFullscreen}
      onToggleFullscreen={onToggleFullscreen}
    />
  ),
};
