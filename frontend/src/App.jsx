import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { Navbar } from './components/Navbar';
import { ToastBanner } from './components/ToastBanner';
import { OverviewPage } from './pages/OverviewPage';
import { UserDashboardPage } from './pages/UserDashboardPage';
import { CaptainDashboardPage } from './pages/CaptainDashboardPage';
import { LiveRideDemoPage } from './pages/LiveRideDemoPage';
import { ApiMonitorPage } from './pages/ApiMonitorPage';

function AppShell() {
  const { toast, dismissToast } = useApp();

  return (
    <div className="app-shell">
      <Navbar />
      <main className="main-content">
        <Routes>
          <Route path="/" element={<OverviewPage />} />
          <Route path="/user" element={<UserDashboardPage />} />
          <Route path="/captain" element={<CaptainDashboardPage />} />
          <Route path="/demo" element={<LiveRideDemoPage />} />
          <Route path="/monitor" element={<ApiMonitorPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <ToastBanner toast={toast} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </BrowserRouter>
  );
}
