import { useCallback, useEffect, useState } from 'react';
import type { AppStatePayload, UserProfile } from './types/resqnet';
import { apiService } from './services/api.service';
import { isSupabaseConfigured, supabase } from './services/supabase';
import { Layout, type NavPageId, type ToastNotice } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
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
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(null);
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

  const refreshState = useCallback(
    async (forceDemo = false) => {
      try {
        const nextState = await apiService.fetchState(forceDemo);
        setState(nextState);
      } catch (err) {
        notify(
          'error',
          err instanceof Error ? err.message : 'Unable to load operational data.'
        );
      }
    },
    [notify]
  );

  // Restore Supabase Connected session if configured; keep custom Bearer tokens in React memory only
  useEffect(() => {
    let mounted = true;
    async function init() {
      let isDemoBoot = true;
      if (isSupabaseConfigured && supabase) {
        const { data } = await supabase.auth.getSession();
        if (data.session && mounted) {
          const restored = await apiService.restoreSession(data.session.access_token);
          if (restored && mounted) {
            setUser(restored);
            setToken(data.session.access_token);
            isDemoBoot = Boolean(restored.isDemo);
          }
        }
      }
      await refreshState(isDemoBoot);
      if (mounted) setLoading(false);
    }
    init();
    return () => {
      mounted = false;
    };
  }, [refreshState]);

  const handleAuthenticated = async (authUser: UserProfile, authToken: string) => {
    setUser(authUser);
    setToken(authToken);
    setActivePage('dashboard');
    await refreshState(Boolean(authUser.isDemo));
    notify(
      'success',
      authUser.isDemo
        ? 'Entered Demo Coordinator Mode with clearly labeled SIMULATED DATA.'
        : `Signed in as ${authUser.fullName}.`
    );
  };

  const handleLogout = async () => {
    if (isSupabaseConfigured && supabase && !user?.isDemo) {
      await supabase.auth.signOut();
    }
    setUser(null);
    setToken(null);
    setActivePage('dashboard');
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#070D19] text-sm text-slate-300">
        Initializing RESQNET AI Command Environment...
      </div>
    );
  }

  if (!user) {
    return <LoginPage onAuthenticated={handleAuthenticated} />;
  }

  if (!state) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#070D19] text-sm text-slate-300">
        Loading operational state...
      </div>
    );
  }

  return (
    <Layout
      activePage={activePage}
      onNavigate={setActivePage}
      user={user}
      mode={state.mode}
      onLogout={handleLogout}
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
          token={token}
          isDemo={Boolean(user.isDemo)}
          onRefresh={() => refreshState(Boolean(user.isDemo))}
          onNotify={notify}
        />
      )}
      {activePage === 'inventory' && (
        <InventoryPage
          inventory={state.inventory}
          reliefOrders={state.reliefOrders}
          token={token}
          isDemo={Boolean(user.isDemo)}
          onRefresh={() => refreshState(Boolean(user.isDemo))}
          onNotify={notify}
        />
      )}
      {activePage === 'vehicles' && (
        <VehiclesPage
          vehicles={state.vehicles}
          token={token}
          isDemo={Boolean(user.isDemo)}
          onRefresh={() => refreshState(Boolean(user.isDemo))}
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
          token={token}
          isDemo={Boolean(user.isDemo)}
          onRefresh={() => refreshState(Boolean(user.isDemo))}
          onNotify={notify}
        />
      )}
      {activePage === 'map' && <MapPage state={state} />}
      {activePage === 'agents' && (
        <AgentsPage
          state={state}
          token={token}
          isDemo={Boolean(user.isDemo)}
          onRefresh={() => refreshState(Boolean(user.isDemo))}
          onMissionGenerated={() => setActivePage('missions')}
          onNotify={notify}
        />
      )}
      {activePage === 'missions' && (
        <MissionsPage
          missions={state.missions}
          mode={state.mode}
          token={token}
          onRefresh={() => refreshState(Boolean(user.isDemo))}
          onNotify={notify}
        />
      )}
      {activePage === 'reports' && <ReportsPage state={state} />}
    </Layout>
  );
}
