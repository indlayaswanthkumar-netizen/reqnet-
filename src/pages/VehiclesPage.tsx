import { useState, type FormEvent } from 'react';
import { MapPin, Plus } from 'lucide-react';
import type { Vehicle, VehicleStatus, VehicleType } from '../types/resqnet';
import { VEHICLE_STATUSES, VEHICLE_TYPES, WAREHOUSE_HUBS } from '../utils/constants';
import { formatNumber } from '../utils/formatters';
import { validatePositiveInt } from '../utils/validation';
import { apiService } from '../services/api.service';
import { ProvenanceTag, SemanticStatus, statusTone } from '../components/StatusText';

interface VehiclesPageProps {
  vehicles: Vehicle[];
  token: string | null;
  isDemo?: boolean;
  onRefresh: () => Promise<void>;
  onOpenMap: () => void;
  onNotify: (tone: 'success' | 'error' | 'info', msg: string) => void;
}

export function VehiclesPage({
  vehicles,
  token,
  isDemo = false,
  onRefresh,
  onOpenMap,
  onNotify,
}: VehiclesPageProps) {
  const [showForm, setShowForm] = useState(false);
  const [callsign, setCallsign] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>('Heavy Relief Truck');
  const [capacityUnits, setCapacityUnits] = useState('1200');
  const [fuelPercent, setFuelPercent] = useState('90');
  const [baseLocation, setBaseLocation] = useState(WAREHOUSE_HUBS[0].name);
  const [busy, setBusy] = useState(false);

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    const cap = Number(capacityUnits);
    const capErr = validatePositiveInt(cap, 'Capacity');
    if (capErr) {
      onNotify('error', capErr);
      return;
    }
    const hub = WAREHOUSE_HUBS.find((h) => h.name === baseLocation) ?? WAREHOUSE_HUBS[0];
    setBusy(true);
    try {
      await apiService.createVehicle(
        {
          callsign: callsign.trim().toUpperCase(),
          vehicleType,
          capacityUnits: cap,
          fuelPercent: Number(fuelPercent),
          baseLocation,
          latitude: hub.latitude,
          longitude: hub.longitude,
        },
        token,
        isDemo
      );
      onNotify('success', `Registered fleet vehicle ${callsign.trim().toUpperCase()}.`);
      setCallsign('');
      setShowForm(false);
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Vehicle registration failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (vehicle: Vehicle, nextStatus: VehicleStatus) => {
    setBusy(true);
    try {
      await apiService.updateVehicle(vehicle.id, { status: nextStatus }, token, isDemo);
      onNotify('success', `${vehicle.callsign} status updated to ${nextStatus}.`);
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Status update failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-semibold text-white">Fleet &amp; Vehicle Registry</h2>
          <p className="text-xs text-slate-400">
            Vehicles cannot be allocated to multiple active missions. IN_TRANSIT telemetry is simulation-only unless live GPS is connected.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenMap}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#1E3252] bg-[#132038] px-3.5 py-2 text-xs font-medium text-cyan-300 hover:bg-[#192A47]"
          >
            <MapPin className="h-3.5 w-3.5" />
            <span>View on Map</span>
          </button>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md bg-cyan-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-cyan-500"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Register Vehicle</span>
          </button>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleRegister}
          className="rounded-lg border border-[#1E3252] bg-[#0F1A2E] p-5 space-y-4"
        >
          <h3 className="text-sm font-semibold text-white">Register Fleet Asset</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs text-slate-300">Callsign</label>
              <input
                type="text"
                required
                value={callsign}
                onChange={(e) => setCallsign(e.target.value)}
                placeholder="RQ-TRK-07"
                className="mt-1 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 font-mono text-sm text-white focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300">Vehicle Type</label>
              <select
                value={vehicleType}
                onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                className="mt-1 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
              >
                {VEHICLE_TYPES.map((vt) => (
                  <option key={vt} value={vt}>
                    {vt}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-300">Capacity (units)</label>
              <input
                type="number"
                min={1}
                required
                value={capacityUnits}
                onChange={(e) => setCapacityUnits(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 font-mono text-sm text-white focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300">Fuel (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={fuelPercent}
                onChange={(e) => setFuelPercent(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 font-mono text-sm text-white focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300">Base Staging Hub</label>
              <select
                value={baseLocation}
                onChange={(e) => setBaseLocation(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
              >
                {WAREHOUSE_HUBS.map((h) => (
                  <option key={h.name} value={h.name}>
                    {h.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-md border border-[#1E3252] bg-[#132038] px-4 py-2 text-xs font-medium text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-md bg-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-500 disabled:opacity-50"
            >
              {busy ? 'Saving...' : 'Save Vehicle'}
            </button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-lg border border-[#1E3252] bg-[#0F1A2E]">
        <table className="w-full min-w-[820px] text-left text-xs">
          <thead className="border-b border-[#1E3252] bg-[#0B1324] text-slate-400">
            <tr>
              <th className="px-4 py-3 font-medium">Callsign</th>
              <th className="px-4 py-3 font-medium">Type</th>
              <th className="px-4 py-3 font-medium text-right">Capacity</th>
              <th className="px-4 py-3 font-medium text-right">Fuel</th>
              <th className="px-4 py-3 font-medium">Current Location</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Mission Link</th>
              <th className="px-4 py-3 font-medium text-right">Update Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1E3252]">
            {vehicles.map((v) => (
              <tr key={v.id} className="hover:bg-[#132038]/60">
                <td className="px-4 py-3.5">
                  <div className="font-mono font-semibold text-white">{v.callsign}</div>
                  <ProvenanceTag label={v.dataSourceLabel} />
                </td>
                <td className="px-4 py-3.5 text-slate-300">{v.vehicleType}</td>
                <td className="px-4 py-3.5 text-right font-mono tabular-nums text-white">
                  {formatNumber(v.capacityUnits)}
                </td>
                <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-300">
                  {v.fuelPercent !== null ? `${v.fuelPercent}%` : '—'}
                </td>
                <td className="px-4 py-3.5 text-slate-300">
                  <div>{v.locationLabel}</div>
                  <div className="font-mono text-[11px] text-slate-500">
                    {v.latitude.toFixed(3)}, {v.longitude.toFixed(3)}{' '}
                    {v.isSimulatedLocation ? '(Simulated)' : ''}
                  </div>
                </td>
                <td className="px-4 py-3.5">
                  <SemanticStatus
                    label={v.status === 'IN_TRANSIT' ? 'IN_TRANSIT (SIM)' : v.status}
                    tone={statusTone(v.status)}
                  />
                </td>
                <td className="px-4 py-3.5 font-mono text-[11px] text-slate-400">
                  {v.assignedMissionId ? v.assignedMissionId.slice(0, 8) : 'Unassigned'}
                </td>
                <td className="px-4 py-3.5 text-right">
                  <select
                    aria-label={`Update status for ${v.callsign}`}
                    value={v.status}
                    disabled={busy}
                    onChange={(e) => handleStatusChange(v, e.target.value as VehicleStatus)}
                    className="rounded border border-[#1E3252] bg-[#070D19] px-2.5 py-1.5 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
                  >
                    {VEHICLE_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
