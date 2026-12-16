import { useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { hasToken } from "./api/client";
import { AppShell } from "./components/AppShell";
import { CommandCenterPage } from "./pages/dashboard/CommandCenterPage";
import { MachineCockpitPage } from "./pages/dashboard/MachineCockpitPage";
import { PublicMonitorPage } from "./pages/dashboard/PublicMonitorPage";
import { MonitorDisplaysPage } from "./pages/MonitorDisplaysPage";
import { OrdersPage } from "./pages/OrdersPage";
import { SchedulePage } from "./pages/SchedulePage";
import { MachinesPage } from "./pages/MachinesPage";
import { MaintenancePage } from "./pages/MaintenancePage";
import { SetupPage } from "./pages/SetupPage";
import { BottlePage } from "./pages/BottlePage";
import { LoginPage } from "./pages/LoginPage";
import { UsersPage } from "./pages/UsersPage";
import { Notification } from "./components/Notification";
import { RequireAdmin, RequireView } from "./components/RouteGuards";

function App() {
  const [authenticated, setAuthenticated] = useState(hasToken);

  return (
    <>
      <Notification />
      <BrowserRouter>
        <Routes>
          <Route path="/monitor/:code" element={<PublicMonitorPage />} />
          <Route
            path="/*"
            element={
              !authenticated ? (
                <LoginPage onAuthenticated={() => setAuthenticated(true)} />
              ) : (
                <Routes>
                  <Route element={<AppShell />}>
                    <Route index element={<RequireView module="dashboard"><CommandCenterPage /></RequireView>} />
                    <Route path="/dashboard/machines/:machineId" element={<RequireView module="dashboard"><MachineCockpitPage /></RequireView>} />
                    <Route path="/orders" element={<RequireView module="orders"><OrdersPage /></RequireView>} />
                    <Route path="/schedule" element={<RequireView module="schedule"><SchedulePage /></RequireView>} />
                    <Route path="/machines" element={<RequireView module="machines"><MachinesPage /></RequireView>} />
                    <Route path="/maintenance" element={<RequireView module="maintenance"><MaintenancePage /></RequireView>} />
                    <Route path="/setup" element={<RequireView module="setup"><SetupPage /></RequireView>} />
                    <Route path="/bottle/*" element={<RequireView module={["bottle", "hot-runner"]}><BottlePage /></RequireView>} />
                    <Route path="/hot-runner" element={<Navigate to="/bottle/hot-runner" replace />} />
                    <Route path="/users" element={<RequireAdmin><UsersPage /></RequireAdmin>} />
                    <Route path="/monitor-displays" element={<RequireAdmin><MonitorDisplaysPage /></RequireAdmin>} />
                  </Route>
                </Routes>
              )
            }
          />
        </Routes>
      </BrowserRouter>
    </>
  );
}

export default App;
