import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import type { AppStatePayload } from '../types/resqnet';
import { exportRowsToCsv, formatNumber } from '../utils/formatters';
import { DonutBreakdownChart, HorizontalBarChart } from '../components/DataCharts';

interface ReportsPageProps {
  state: AppStatePayload;
}

export function ReportsPage({ state }: ReportsPageProps) {
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const inRange = (iso: string) => {
    const t = new Date(iso).getTime();
    if (dateFrom && t < new Date(dateFrom).getTime()) return false;
    if (dateTo && t > new Date(`${dateTo}T23:59:59`).getTime()) return false;
    return true;
  };

  const filteredIncidents = useMemo(
    () => state.incidents.filter((i) => inRange(i.createdAt)),
    [state.incidents, dateFrom, dateTo]
  );
  const filteredOrders = useMemo(
    () => state.reliefOrders.filter((o) => inRange(o.createdAt)),
    [state.reliefOrders, dateFrom, dateTo]
  );
  const filteredMissions = useMemo(
    () => state.missions.filter((m) => inRange(m.createdAt)),
    [state.missions, dateFrom, dateTo]
  );

  const incidentsByType = useMemo(() => {
    const map = new Map<string, number>();
    for (const i of filteredIncidents) {
      map.set(i.disasterType, (map.get(i.disasterType) ?? 0) + 1);
    }
    return Array.from(map.entries()).map(([label, value]) => ({
      label,
      value,
      color: '#06B6D4',
    }));
  }, [filteredIncidents]);

  const vehicleAvailability = [
    {
      label: 'AVAILABLE',
      value: state.vehicles.filter((v) => v.status === 'AVAILABLE').length,
      color: '#10B981',
    },
    {
      label: 'ASSIGNED',
      value: state.vehicles.filter((v) => v.status === 'ASSIGNED').length,
      color: '#06B6D4',
    },
    {
      label: 'IN_TRANSIT (SIM)',
      value: state.vehicles.filter((v) => v.status === 'IN_TRANSIT').length,
      color: '#F59E0B',
    },
    {
      label: 'MAINTENANCE',
      value: state.vehicles.filter((v) => v.status === 'MAINTENANCE').length,
      color: '#EF4444',
    },
  ].filter((x) => x.value > 0);

  const missionStatuses = [
    {
      label: 'PROPOSED',
      value: filteredMissions.filter((m) => m.approvalStatus === 'PROPOSED').length,
      color: '#F59E0B',
    },
    {
      label: 'APPROVED',
      value: filteredMissions.filter((m) => m.approvalStatus === 'APPROVED').length,
      color: '#10B981',
    },
    {
      label: 'REJECTED',
      value: filteredMissions.filter((m) => m.approvalStatus === 'REJECTED').length,
      color: '#EF4444',
    },
  ].filter((x) => x.value > 0);

  const supplyShortages = useMemo(() => {
    const demandById = new Map<string, number>();
    for (const o of filteredOrders) {
      if (o.status === 'REJECTED' || o.status === 'FULFILLED') continue;
      for (const it of o.items) {
        if (it.inventoryId) {
          demandById.set(
            it.inventoryId,
            (demandById.get(it.inventoryId) ?? 0) +
              Math.max(0, it.requestedQuantity - it.allocatedQuantity)
          );
        }
      }
    }
    return state.inventory.map((inv) => {
      const req = demandById.get(inv.id) ?? 0;
      const shortage = Math.max(0, req - inv.availableQuantity);
      return {
        label: inv.itemName,
        value: shortage,
        color: shortage > 0 ? '#EF4444' : '#10B981',
      };
    });
  }, [state.inventory, filteredOrders]);

  const exportIncidentsCsv = () => {
    exportRowsToCsv(
      'resqnet-incidents-report.csv',
      ['ID', 'Title', 'Type', 'Location', 'Severity', 'Affected Population', 'Status', 'Data Source'],
      filteredIncidents.map((i) => [
        i.id,
        i.title,
        i.disasterType,
        i.locationName,
        i.severity,
        i.affectedPopulation,
        i.status,
        i.dataSourceLabel,
      ])
    );
  };

  const exportInventoryCsv = () => {
    exportRowsToCsv(
      'resqnet-inventory-report.csv',
      ['SKU', 'Item Name', 'Category', 'Warehouse', 'Available Quantity', 'Minimum Threshold', 'Unit', 'Data Source'],
      state.inventory.map((inv) => [
        inv.sku,
        inv.itemName,
        inv.category,
        inv.warehouseName,
        inv.availableQuantity,
        inv.minimumThreshold,
        inv.unit,
        inv.dataSourceLabel,
      ])
    );
  };

  const exportMissionsCsv = () => {
    exportRowsToCsv(
      'resqnet-missions-report.csv',
      ['Mission Code', 'Incident', 'Destination', 'Vehicle', 'Priority', 'Approval Status', 'Distance KM', 'Execution Mode', 'Data Source'],
      filteredMissions.map((m) => [
        m.missionCode,
        m.incidentTitle,
        m.destinationName,
        m.recommendedVehicleCallsign ?? 'None',
        m.priority,
        m.approvalStatus,
        m.distanceKm ?? '',
        m.executionMode,
        m.dataSourceLabel,
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-lg border border-[#1E3252] bg-[#0F1A2E] p-5 lg:flex-row lg:items-center">
        <div>
          <h2 className="text-lg font-semibold text-white">Operational Reports &amp; CSV Exports</h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Computed directly from active database / simulated records.{' '}
            {state.mode === 'DEMO' ? 'All figures currently reflect SIMULATED DATA.' : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="date"
            aria-label="Filter from date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-1.5 font-mono text-xs text-white focus:border-cyan-500 focus:outline-none"
          />
          <span className="text-xs text-slate-400">to</span>
          <input
            type="date"
            aria-label="Filter to date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-1.5 font-mono text-xs text-white focus:border-cyan-500 focus:outline-none"
          />
          {(dateFrom || dateTo) && (
            <button
              type="button"
              onClick={() => {
                setDateFrom('');
                setDateTo('');
              }}
              className="text-xs text-cyan-400 hover:text-cyan-300"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* CSV Download Actions */}
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={exportIncidentsCsv}
          className="inline-flex items-center gap-2 rounded-md border border-[#1E3252] bg-[#0F1A2E] px-4 py-2 text-xs font-medium text-slate-200 hover:bg-[#132038]"
        >
          <Download className="h-3.5 w-3.5 text-cyan-400" />
          <span>Export Incidents CSV ({formatNumber(filteredIncidents.length)})</span>
        </button>
        <button
          type="button"
          onClick={exportInventoryCsv}
          className="inline-flex items-center gap-2 rounded-md border border-[#1E3252] bg-[#0F1A2E] px-4 py-2 text-xs font-medium text-slate-200 hover:bg-[#132038]"
        >
          <Download className="h-3.5 w-3.5 text-cyan-400" />
          <span>Export Inventory CSV ({formatNumber(state.inventory.length)})</span>
        </button>
        <button
          type="button"
          onClick={exportMissionsCsv}
          className="inline-flex items-center gap-2 rounded-md border border-[#1E3252] bg-[#0F1A2E] px-4 py-2 text-xs font-medium text-slate-200 hover:bg-[#132038]"
        >
          <Download className="h-3.5 w-3.5 text-cyan-400" />
          <span>Export Missions CSV ({formatNumber(filteredMissions.length)})</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <HorizontalBarChart
          title="Incidents by Disaster Type"
          items={incidentsByType}
          unit="incidents"
        />
        <HorizontalBarChart
          title="Active Supply Shortages"
          subtitle="Shortage = max(0, Requested Order Units − Available Stock)"
          items={supplyShortages}
          unit="units"
        />
        <DonutBreakdownChart
          title="Vehicle Availability Breakdown"
          items={vehicleAvailability}
        />
        <DonutBreakdownChart
          title="Mission Approval Breakdown"
          items={missionStatuses}
        />
      </div>
    </div>
  );
}
