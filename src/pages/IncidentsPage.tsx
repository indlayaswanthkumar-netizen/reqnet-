import { useState, type FormEvent } from 'react';
import { CloudRain, Edit2, Plus, Trash2 } from 'lucide-react';
import type { DisasterType, Incident, IncidentStatus, WeatherReport } from '../types/resqnet';
import { DISASTER_TYPES, INCIDENT_STATUSES } from '../utils/constants';
import { formatNumber, formatTimestamp } from '../utils/formatters';
import { validateCoordinates, validateNonNegativeInt } from '../utils/validation';
import { apiService } from '../services/api.service';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ProvenanceTag, SemanticStatus, statusTone } from '../components/StatusText';

interface IncidentsPageProps {
  incidents: Incident[];
  token: string | null;
  isDemo?: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (tone: 'success' | 'error' | 'info', msg: string) => void;
}

export function IncidentsPage({ incidents, token, isDemo = false, onRefresh, onNotify }: IncidentsPageProps) {
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Incident | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Incident | null>(null);
  const [weatherPreview, setWeatherPreview] = useState<{
    incidentTitle: string;
    report: WeatherReport;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const [title, setTitle] = useState('');
  const [disasterType, setDisasterType] = useState<DisasterType>('Flood');
  const [locationName, setLocationName] = useState('');
  const [latitude, setLatitude] = useState('14.1950');
  const [longitude, setLongitude] = useState('79.1580');
  const [severity, setSeverity] = useState('7');
  const [affectedPopulation, setAffectedPopulation] = useState('5000');
  const [status, setStatus] = useState<IncidentStatus>('ACTIVE');
  const [description, setDescription] = useState('');

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setDisasterType('Flood');
    setLocationName('');
    setLatitude('14.1950');
    setLongitude('79.1580');
    setSeverity('7');
    setAffectedPopulation('5000');
    setStatus('ACTIVE');
    setDescription('');
    setShowForm(true);
  };

  const openEdit = (inc: Incident) => {
    setEditing(inc);
    setTitle(inc.title);
    setDisasterType(inc.disasterType);
    setLocationName(inc.locationName);
    setLatitude(String(inc.latitude));
    setLongitude(String(inc.longitude));
    setSeverity(String(inc.severity));
    setAffectedPopulation(String(inc.affectedPopulation));
    setStatus(inc.status);
    setDescription(inc.description);
    setShowForm(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const lat = Number(latitude);
    const lng = Number(longitude);
    const sev = Number(severity);
    const pop = Number(affectedPopulation);

    const coordErr = validateCoordinates(lat, lng);
    if (coordErr) {
      onNotify('error', coordErr);
      return;
    }
    const popErr = validateNonNegativeInt(pop, 'Affected population');
    if (popErr) {
      onNotify('error', popErr);
      return;
    }
    if (!Number.isInteger(sev) || sev < 1 || sev > 10) {
      onNotify('error', 'Severity must be a whole number from 1 to 10.');
      return;
    }

    setBusy(true);
    try {
      const payload = {
        title: title.trim(),
        disasterType,
        locationName: locationName.trim(),
        latitude: lat,
        longitude: lng,
        severity: sev,
        affectedPopulation: pop,
        status,
        description: description.trim(),
      };
      if (editing) {
        await apiService.updateIncident(editing.id, payload, token, isDemo);
        onNotify('success', `Updated incident "${payload.title}".`);
      } else {
        await apiService.createIncident(payload, token, isDemo);
        onNotify('success', `Created incident "${payload.title}".`);
      }
      setShowForm(false);
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save incident.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await apiService.deleteIncident(deleteTarget.id, token, isDemo);
      onNotify('success', `Removed incident "${deleteTarget.title}".`);
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to delete incident.');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckWeather = async (inc: Incident) => {
    try {
      const report = await apiService.fetchWeather(inc.latitude, inc.longitude, isDemo);
      setWeatherPreview({ incidentTitle: inc.title, report });
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Weather lookup failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-semibold text-white">Disaster Incidents</h2>
          <p className="text-xs text-slate-400">
            Track reported disaster zones, estimated affected population, and field verification status.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-md bg-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-500 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>Report Incident</span>
        </button>
      </div>

      {weatherPreview && (
        <div className="rounded-lg border border-cyan-500/30 bg-[#0F1A2E] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <CloudRain className="h-4 w-4 text-cyan-400" />
              <span>Weather Telemetry: {weatherPreview.incidentTitle}</span>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <ProvenanceTag label={weatherPreview.report.dataSourceLabel} />
              <span className="text-slate-400">{weatherPreview.report.provider}</span>
              <button
                type="button"
                onClick={() => setWeatherPreview(null)}
                className="text-slate-400 hover:text-white"
              >
                Dismiss
              </button>
            </div>
          </div>
          <div className="mt-2 flex flex-wrap gap-6 font-mono text-xs tabular-nums text-slate-300">
            <span>Condition: {weatherPreview.report.conditionSummary}</span>
            <span>Temp: {weatherPreview.report.temperatureC} °C</span>
            <span>Precip: {weatherPreview.report.precipitationMm} mm</span>
            <span>Wind: {weatherPreview.report.windSpeedKmh} km/h</span>
            <span>Retrieved: {formatTimestamp(weatherPreview.report.retrievedAt)}</span>
          </div>
          {weatherPreview.report.note && (
            <p className="mt-1.5 text-[11px] text-amber-300">{weatherPreview.report.note}</p>
          )}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-lg border border-[#1E3252] bg-[#0F1A2E] p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">
              {editing ? 'Edit Disaster Incident' : 'Create Disaster Incident'}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-xs text-slate-400 hover:text-white"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs text-slate-300">Incident Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Krishna Delta Flash Flood"
                className="mt-1 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300">Disaster Type</label>
              <select
                value={disasterType}
                onChange={(e) => setDisasterType(e.target.value as DisasterType)}
                className="mt-1 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
              >
                {DISASTER_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-300">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as IncidentStatus)}
                className="mt-1 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
              >
                {INCIDENT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-300">Location Name</label>
              <input
                type="text"
                required
                value={locationName}
                onChange={(e) => setLocationName(e.target.value)}
                placeholder="City / District Corridor"
                className="mt-1 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300">Latitude</label>
              <input
                type="number"
                step="0.0001"
                required
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 font-mono text-sm text-white focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300">Longitude</label>
              <input
                type="number"
                step="0.0001"
                required
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 font-mono text-sm text-white focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300">Severity (1–10)</label>
              <input
                type="number"
                min={1}
                max={10}
                required
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 font-mono text-sm text-white focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300">Est. Affected Population</label>
              <input
                type="number"
                min={0}
                required
                value={affectedPopulation}
                onChange={(e) => setAffectedPopulation(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 font-mono text-sm text-white focus:border-cyan-500 focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-300">Situation Description</label>
            <textarea
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe impact, damaged infrastructure, and urgent needs..."
              className="mt-1 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
            />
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
              {busy ? 'Saving...' : editing ? 'Update Incident' : 'Save Incident'}
            </button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-lg border border-[#1E3252] bg-[#0F1A2E]">
        <table className="w-full min-w-[780px] text-left text-xs">
          <thead className="border-b border-[#1E3252] bg-[#0B1324] text-slate-400">
            <tr>
              <th className="px-4 py-3 font-medium">Incident</th>
              <th className="px-4 py-3 font-medium">Type</th>
              <th className="px-4 py-3 font-medium">Location</th>
              <th className="px-4 py-3 font-medium text-right">Severity</th>
              <th className="px-4 py-3 font-medium text-right">Affected Est.</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Source</th>
              <th className="px-4 py-3 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1E3252]">
            {incidents.map((inc) => (
              <tr key={inc.id} className="hover:bg-[#132038]/60">
                <td className="px-4 py-3.5">
                  <div className="font-medium text-white">{inc.title}</div>
                  <div className="mt-0.5 max-w-xs truncate text-[11px] text-slate-400">
                    {inc.description}
                  </div>
                </td>
                <td className="px-4 py-3.5 text-slate-300">{inc.disasterType}</td>
                <td className="px-4 py-3.5 text-slate-300">
                  <div>{inc.locationName}</div>
                  <div className="font-mono text-[11px] text-slate-500">
                    {inc.latitude.toFixed(3)}, {inc.longitude.toFixed(3)}
                  </div>
                </td>
                <td className="px-4 py-3.5 text-right font-mono tabular-nums text-white">
                  {inc.severity}/10
                </td>
                <td className="px-4 py-3.5 text-right font-mono tabular-nums text-white">
                  {formatNumber(inc.affectedPopulation)}
                </td>
                <td className="px-4 py-3.5">
                  <SemanticStatus label={inc.status} tone={statusTone(inc.status)} />
                </td>
                <td className="px-4 py-3.5">
                  <ProvenanceTag label={inc.dataSourceLabel} />
                </td>
                <td className="px-4 py-3.5 text-right">
                  <div className="inline-flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCheckWeather(inc)}
                      title="Check Weather"
                      className="rounded p-1.5 text-cyan-400 hover:bg-[#192A47]"
                    >
                      <CloudRain className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(inc)}
                      title="Edit Incident"
                      className="rounded p-1.5 text-slate-300 hover:bg-[#192A47]"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(inc)}
                      title="Delete Incident"
                      className="rounded p-1.5 text-red-400 hover:bg-red-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Disaster Incident"
        description={`Are you sure you want to permanently remove "${deleteTarget?.title}"? Associated records may be affected.`}
        confirmLabel="Delete Incident"
        tone="danger"
        busy={busy}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
