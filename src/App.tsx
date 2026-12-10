import { useCallback, useEffect, useState } from 'react';
import type { AppStatePayload } from './types/resqnet';
import { apiService } from './services/api.service';
import { isSupabaseConfigured } from './services/supabase';
import { createInitialSeedData } from './data/seedData';
import { Layout, type NavPageId, type ToastNotice } from './components/Layout';
import { DashboardPage } from './pages/DashboardPage';
import { IncidentsPage } from './pages/IncidentsPage';
import { InventoryPage } from './pages/InventoryPage';
import { VehiclesPage } from './pages/VehiclesPage';
import { ReliefOrdersPage } from './pages/ReliefOrdersPage';
import { MapPage } from './pages/MapPage';
import { AgentsPage } from './pages/AgentsPage';
import { MissionsPage } from './pages/MissionsPage';
import { ReportsPage } from './pages/ReportsPage';

export default function App() {
  const [activePage, setActivePage] = useState<NavPageId>('dashboard');
  const [state, setState] = useState<AppStatePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  const notify = useCallback((tone: ToastNotice['tone'], message: string) => {
    const id = crypto.randomUUID();
    setToasts((prev) => [...prev.slice(-3), { id, tone, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshState = useCallback(async () => {
    try {
      const nextState = await apiService.fetchState(!isSupabaseConfigured);
      setState(nextState);
    } catch {
      // Fallback cleanly to initial simulated seed data if backend API is unavailable
      setState((prev) => prev ?? { mode: 'DEMO', ...createInitialSeedData() });
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    async function init() {
      await refreshState();
      if (mounted) setLoading(false);
    }
    init();
    return () => {
      mounted = false;
    };
  }, [refreshState]);

  if (loading || !state) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#070D19] text-sm text-slate-300">
        Initializing RESQNET AI Command Center...
      </div>
    );
  }

  const isDemoMode = state.mode === 'DEMO';

  return (
    <Layout
      activePage={activePage}
      onNavigate={setActivePage}
      mode={state.mode}
      onQuickCoordinate={() => setActivePage('agents')}
      toasts={toasts}
      onDismissToast={dismissToast}
    >
      {activePage === 'dashboard' && (
        <DashboardPage state={state} onNavigate={setActivePage} />
      )}
      {activePage === 'incidents' && (
        <IncidentsPage
          incidents={state.incidents}
          token={null}
          isDemo={isDemoMode}
          onRefresh={refreshState}
          onNotify={notify}
        />
      )}
      {activePage === 'inventory' && (
        <InventoryPage
          inventory={state.inventory}
          reliefOrders={state.reliefOrders}
          token={null}
          isDemo={isDemoMode}
          onRefresh={refreshState}
          onNotify={notify}
        />
      )}
      {activePage === 'vehicles' && (
        <VehiclesPage
          vehicles={state.vehicles}
          token={null}
          isDemo={isDemoMode}
          onRefresh={refreshState}
          onOpenMap={() => setActivePage('map')}
          onNotify={notify}
        />
      )}
      {activePage === 'relief-orders' && (
        <ReliefOrdersPage
          orders={state.reliefOrders}
          incidents={state.incidents}
          zones={state.affectedZones}
          inventory={state.inventory}
          token={null}
          isDemo={isDemoMode}
          onRefresh={refreshState}
          onNotify={notify}
        />
      )}
      {activePage === 'map' && <MapPage state={state} />}
      {activePage === 'agents' && (
        <AgentsPage
          state={state}
          token={null}
          isDemo={isDemoMode}
          onRefresh={refreshState}
          onMissionGenerated={() => setActivePage('missions')}
          onNotify={notify}
        />
      )}
      {activePage === 'missions' && (
        <MissionsPage
          missions={state.missions}
          mode={state.mode}
          token={null}
          onRefresh={refreshState}
          onNotify={notify}
        />
      )}
      {activePage === 'reports' && <ReportsPage state={state} />}
    </Layout>
  );
}
