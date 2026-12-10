import { AlertTriangle, ArrowRight, Bot, ClipboardCheck, Flame, Package, Truck } from 'lucide-react';
import type { AppStatePayload } from '../types/resqnet';
import { formatNumber, formatTimestamp } from '../utils/formatters';
import { AGENT_DEFINITIONS } from '../utils/constants';
import { DonutBreakdownChart, HorizontalBarChart } from '../components/DataCharts';
import { ProvenanceTag, SemanticStatus, priorityTone, statusTone } from '../components/StatusText';
import type { NavPageId } from '../components/Layout';

interface DashboardPageProps {
  state: AppStatePayload;
  onNavigate: (page: NavPageId) => void;
}

export function DashboardPage({ state, onNavigate }: DashboardPageProps) {
  const activeIncidents = state.incidents.filter((i) => i.status === 'ACTIVE');
  const totalPopulation = state.incidents.reduce((acc, i) => acc + i.affectedPopulation, 0);
  const availableVehicles = state.vehicles.filter((v) => v.status === 'AVAILABLE').length;
  const totalInventoryUnits = state.inventory.reduce((acc, i) => acc + i.availableQuantity, 0);
  const lowStockItems = state.inventory.filter((i) => i.availableQuantity <= i.minimumThreshold);
  const pendingOrders = state.reliefOrders.filter(
    (o) => o.status === 'PENDING' || o.status === 'UNDER REVIEW'
  );
  const proposedMissions = state.missions.filter((m) => m.approvalStatus === 'PROPOSED');

  const inventoryByCategory = state.inventory.map((item) => ({
    label: item.category,
    value: item.availableQuantity,
    color: item.availableQuantity <= item.minimumThreshold ? '#F59E0B' : '#06B6D4',
  }));

  const orderPriorityCounts = [
    {
      label: 'CRITICAL',
      value: state.reliefOrders.filter((o) => o.priority === 'CRITICAL').length,
      color: '#EF4444',
    },
    {
      label: 'HIGH',
      value: state.reliefOrders.filter((o) => o.priority === 'HIGH').length,
      color: '#F59E0B',
    },
    {
      label: 'MEDIUM',
      value: state.reliefOrders.filter((o) => o.priority === 'MEDIUM').length,
      color: '#06B6D4',
    },
    {
      label: 'LOW',
      value: state.reliefOrders.filter((o) => o.priority === 'LOW').length,
      color: '#64748B',
    },
  ].filter((x) => x.value > 0);

  return (
    <div className="space-y-6">
      {/* Operational Notice */}
      <div className="flex flex-col justify-between gap-3 rounded-lg border border-[#1E3252] bg-[#0F1A2E] px-5 py-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-semibold text-white">
            Emergency Logistics Command Overview
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            {state.mode === 'CONNECTED'
              ? 'Connected to live Supabase PostgreSQL & Edge Functions · Human approval mandatory before dispatch.'
              : 'Operating in Demo Mode with SIMULATED DATA · All mission proposals require human approval.'}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('missions')}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#1E3252] bg-[#132038] px-3 py-2 text-xs font-medium text-cyan-300 hover:bg-[#192A47] whitespace-nowrap"
          >
            <span>Review {proposedMissions.length} Proposed Missions</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div className="rounded-lg border border-[#1E3252] bg-[#0F1A2E] p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Active Incidents</span>
            <Flame className="h-4 w-4 text-red-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-white">
            {formatNumber(activeIncidents.length)}
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-400">
            <span>{formatNumber(totalPopulation)} est. affected</span>
            <span aria-hidden="true">·</span>
            <ProvenanceTag label={state.mode === 'CONNECTED' ? 'LIVE DATA' : 'SIMULATED DATA'} />
          </div>
        </div>

        <div className="rounded-lg border border-[#1E3252] bg-[#0F1A2E] p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Available Inventory</span>
            <Package className="h-4 w-4 text-cyan-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-white">
            {formatNumber(totalInventoryUnits)}
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-400">
            <span className={lowStockItems.length > 0 ? 'text-amber-400' : 'text-emerald-400'}>
              {lowStockItems.length} low-stock alerts
            </span>
            <span aria-hidden="true">·</span>
            <span>{state.inventory.length} SKU lines</span>
          </div>
        </div>

        <div className="rounded-lg border border-[#1E3252] bg-[#0F1A2E] p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Fleet &amp; Relief Queue</span>
            <Truck className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-white">
            {availableVehicles} / {state.vehicles.length}
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-400">
            <span>Vehicles AVAILABLE</span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-300">{pendingOrders.length} pending orders</span>
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <HorizontalBarChart
          title="Available Supply Inventory by Category"
          subtitle="Amber indicates stock at or below minimum threshold"
          items={inventoryByCategory}
          unit="units"
        />
        <DonutBreakdownChart
          title="Relief Orders by Priority"
          subtitle="Active and queued relief requests across affected zones"
          items={orderPriorityCounts}
        />
      </div>

      {/* Alerts + Agent Swarm Status */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Critical Disaster & Stock Alerts */}
        <div className="rounded-lg border border-[#1E3252] bg-[#0F1A2E] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Critical Alerts &amp; Incidents</h3>
            <button
              type="button"
              onClick={() => onNavigate('incidents')}
              className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
            >
              Manage Disasters
            </button>
          </div>
          <div className="divide-y divide-[#1E3252]">
            {state.incidents.slice(0, 4).map((inc) => (
              <div key={inc.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium text-white">{inc.title}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span>{inc.disasterType}</span>
                      <span aria-hidden="true">·</span>
                      <span>{inc.locationName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">Severity {inc.severity}/10</span>
                    </div>
                  </div>
                  <SemanticStatus label={inc.status} tone={statusTone(inc.status)} />
                </div>
              </div>
            ))}
            {lowStockItems.map((item) => (
              <div key={item.id} className="py-3 last:pb-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 text-amber-400 shrink-0" />
                    <div>
                      <div className="text-xs font-medium text-amber-200">
                        Low Stock Alert: {item.itemName}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-400">
                        Available: {formatNumber(item.availableQuantity)} {item.unit} (Min threshold:{' '}
                        {formatNumber(item.minimumThreshold)})
                      </div>
                    </div>
                  </div>
                  <ProvenanceTag label={item.dataSourceLabel} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Six Specialized Agents Feed */}
        <div className="rounded-lg border border-[#1E3252] bg-[#0F1A2E] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Multi-Agent Swarm Status</h3>
            <button
              type="button"
              onClick={() => onNavigate('agents')}
              className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
            >
              Open Agent Command
            </button>
          </div>
          <div className="divide-y divide-[#1E3252]">
            {AGENT_DEFINITIONS.map((def) => {
              const latest = state.agentLogs.find(
                (l) => l.agentKey === def.key || l.agentName === def.name
              );
              return (
                <div key={def.key} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Bot className="h-4 w-4 text-cyan-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium text-white">{def.name}</div>
                      <div className="truncate text-[11px] text-slate-400">
                        {latest ? latest.outputSummary : 'Ready for orchestration'}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <SemanticStatus
                      label={latest ? latest.status : 'IDLE'}
                      tone={latest ? statusTone(latest.status) : 'neutral'}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Proposed Missions & Recent Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-[#1E3252] bg-[#0F1A2E] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Missions Awaiting Human Review</h3>
            <button
              type="button"
              onClick={() => onNavigate('missions')}
              className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
            >
              Mission Control
            </button>
          </div>
          {state.missions.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              No proposed missions yet. Run AI Coordination to generate a proposal.
            </p>
          ) : (
            <div className="divide-y divide-[#1E3252]">
              {state.missions.slice(0, 4).map((m) => (
                <div key={m.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <ClipboardCheck className="h-4 w-4 text-cyan-400 shrink-0" />
                      <span className="font-mono text-xs font-semibold text-white">
                        {m.missionCode}
                      </span>
                      <span className="truncate text-xs text-slate-300">{m.destinationName}</span>
                    </div>
                    <SemanticStatus label={m.approvalStatus} tone={statusTone(m.approvalStatus)} />
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                    <SemanticStatus label={m.priority} tone={priorityTone(m.priority)} />
                    <span aria-hidden="true">·</span>
                    <span>Vehicle: {m.recommendedVehicleCallsign ?? 'None'}</span>
                    <span aria-hidden="true">·</span>
                    <ProvenanceTag label={m.dataSourceLabel} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-lg border border-[#1E3252] bg-[#0F1A2E] p-5">
          <h3 className="mb-4 text-sm font-semibold text-white">Recent Operational Activity</h3>
          <div className="divide-y divide-[#1E3252]">
            {state.activityLogs.slice(0, 5).map((act) => (
              <div key={act.id} className="py-2.5 first:pt-0 last:pb-0">
                <div className="text-xs text-slate-200">{act.description}</div>
                <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500">
                  <span>{act.actorEmail}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{formatTimestamp(act.createdAt)}</span>
                  <span aria-hidden="true">·</span>
                  <ProvenanceTag label={act.dataSourceLabel} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
