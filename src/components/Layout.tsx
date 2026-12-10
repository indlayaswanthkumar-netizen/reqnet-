import { useState, type ReactNode } from 'react';
import {
  Activity,
  BarChart3,
  Bot,
  ClipboardCheck,
  Flame,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Package,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import type { UserProfile } from '../types/resqnet';

export type NavPageId =
  | 'dashboard'
  | 'incidents'
  | 'inventory'
  | 'vehicles'
  | 'relief-orders'
  | 'map'
  | 'agents'
  | 'missions'
  | 'reports';

export interface ToastNotice {
  id: string;
  tone: 'success' | 'error' | 'info';
  message: string;
}

const NAV_ITEMS: Array<{ id: NavPageId; label: string; Icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Command Center', Icon: LayoutDashboard },
  { id: 'incidents', label: 'Disasters', Icon: Flame },
  { id: 'inventory', label: 'Supply Inventory', Icon: Package },
  { id: 'vehicles', label: 'Fleet Vehicles', Icon: Truck },
  { id: 'relief-orders', label: 'Relief Orders', Icon: Activity },
  { id: 'map', label: 'Operations Map', Icon: MapPin },
  { id: 'agents', label: 'AI Agent Swarm', Icon: Bot },
  { id: 'missions', label: 'Mission Control', Icon: ClipboardCheck },
  { id: 'reports', label: 'Reports & CSV', Icon: BarChart3 },
];

interface LayoutProps {
  activePage: NavPageId;
  onNavigate: (page: NavPageId) => void;
  user: UserProfile;
  mode: 'DEMO' | 'CONNECTED';
  onLogout: () => void;
  onQuickCoordinate: () => void;
  toasts: ToastNotice[];
  onDismissToast: (id: string) => void;
  children: ReactNode;
}

export function Layout({
  activePage,
  onNavigate,
  user,
  mode,
  onLogout,
  onQuickCoordinate,
  toasts,
  onDismissToast,
  children,
}: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const activeNav = NAV_ITEMS.find((n) => n.id === activePage) ?? NAV_ITEMS[0];

  const handleSelectPage = (page: NavPageId) => {
    onNavigate(page);
    setMobileMenuOpen(false);
  };

  return (
    <div className="flex min-h-screen bg-[#070D19] text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[#1E3252] bg-[#0B1324] lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-[#1E3252] px-5">
          <ShieldCheck className="h-5 w-5 text-cyan-400 shrink-0" />
          <span className="text-base font-bold tracking-tight text-white whitespace-nowrap">
            RESQNET AI
          </span>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Primary Navigation">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const active = id === activePage;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSelectPage(id)}
                className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#132038] text-cyan-300'
                    : 'text-slate-300 hover:bg-[#0F1A2E] hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#1E3252] p-4">
          <div className="text-xs font-medium text-white truncate">{user.fullName}</div>
          <div className="mt-0.5 text-[11px] text-slate-400 truncate">
            {user.role.toUpperCase()} · {mode === 'CONNECTED' ? 'SUPABASE' : 'DEMO MODE'}
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-md border border-[#1E3252] bg-[#0F1A2E] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-[#162540]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-64 flex-col border-r border-[#1E3252] bg-[#0B1324]">
            <div className="flex h-16 items-center justify-between border-b border-[#1E3252] px-5">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-cyan-400" />
                <span className="text-base font-bold text-white">RESQNET AI</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded p-1 text-slate-400 hover:text-white"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 px-3 py-4">
              {NAV_ITEMS.map(({ id, label, Icon }) => {
                const active = id === activePage;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectPage(id)}
                    className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium ${
                      active
                        ? 'bg-[#132038] text-cyan-300'
                        : 'text-slate-300 hover:bg-[#0F1A2E] hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-[#1E3252] p-4">
              <button
                type="button"
                onClick={onLogout}
                className="flex w-full items-center justify-center gap-2 rounded-md border border-[#1E3252] bg-[#0F1A2E] px-3 py-2 text-xs font-medium text-slate-200"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between gap-4 border-b border-[#1E3252] bg-[#0B1324] px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md border border-[#1E3252] p-2 text-slate-300 hover:bg-[#132038] lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-semibold text-white truncate">
                <span>{activeNav.label}</span>
                <span className="hidden text-slate-500 sm:inline" aria-hidden="true">
                  ·
                </span>
                <span
                  className={`hidden font-mono text-xs sm:inline ${
                    mode === 'CONNECTED' ? 'text-emerald-400' : 'text-amber-300'
                  }`}
                >
                  {mode === 'CONNECTED' ? 'CONNECTED MODE' : 'DEMO MODE (SIMULATED)'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onQuickCoordinate}
              className="rounded-md bg-cyan-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-cyan-500 transition-colors whitespace-nowrap shrink-0"
            >
              Run AI Coordination
            </button>
          </div>
        </header>

        {/* Toast Stack */}
        {toasts.length > 0 && (
          <div className="fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0">
            {toasts.map((t) => (
              <div
                key={t.id}
                role="status"
                className={`flex items-start justify-between gap-3 rounded-md border px-4 py-3 text-xs shadow-lg ${
                  t.tone === 'error'
                    ? 'border-red-500/40 bg-[#1B1016] text-red-200'
                    : t.tone === 'success'
                    ? 'border-emerald-500/40 bg-[#0D1E1A] text-emerald-200'
                    : 'border-cyan-500/40 bg-[#0F1A2E] text-cyan-100'
                }`}
              >
                <span className="leading-relaxed">{t.message}</span>
                <button
                  type="button"
                  onClick={() => onDismissToast(t.id)}
                  className="text-slate-400 hover:text-white"
                  aria-label="Dismiss notification"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <main className="flex-1 overflow-x-hidden p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
