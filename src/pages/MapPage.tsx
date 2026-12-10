import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { AppStatePayload } from '../types/resqnet';
import { formatNumber, formatTimestamp } from '../utils/formatters';

interface MapPageProps {
  state: AppStatePayload;
}

function createMarkerIcon(color: string, label: string): L.DivIcon {
  return L.divIcon({
    className: 'resqnet-map-marker',
    html: `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:6px;background:${color};border:2px solid #070D19;color:#ffffff;font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:700;box-shadow:0 4px 12px rgba(0,0,0,0.45);">${label}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
  });
}

export function MapPage({ state }: MapPageProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const [layerFilter, setLayerFilter] = useState<'ALL' | 'INCIDENTS' | 'FLEET' | 'ROUTES'>('ALL');
  const lastUpdated = new Date().toISOString();

  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      mapInstanceRef.current = L.map(mapContainerRef.current, {
        center: [14.15, 79.45],
        zoom: 8,
        zoomControl: true,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 18,
      }).addTo(mapInstanceRef.current);
    }

    const map = mapInstanceRef.current;
    const layerGroup = L.layerGroup().addTo(map);

    // 1. Supply Warehouses (deduplicated by hub name)
    if (layerFilter === 'ALL') {
      const seenHubs = new Set<string>();
      for (const item of state.inventory) {
        if (seenHubs.has(item.warehouseName)) continue;
        seenHubs.add(item.warehouseName);
        L.marker([item.warehouseLat, item.warehouseLng], {
          icon: createMarkerIcon('#0891B2', 'WH'),
        })
          .bindPopup(
            `<div style="font-size:12px;">
              <strong>${item.warehouseName}</strong><br/>
              <span style="color:#94A3B8;">Supply Staging Hub · ${item.dataSourceLabel}</span>
            </div>`
          )
          .addTo(layerGroup);
      }
    }

    // 2. Incidents & Affected Zones
    if (layerFilter === 'ALL' || layerFilter === 'INCIDENTS') {
      for (const inc of state.incidents) {
        L.marker([inc.latitude, inc.longitude], {
          icon: createMarkerIcon('#DC2626', 'IN'),
        })
          .bindPopup(
            `<div style="font-size:12px;max-width:240px;">
              <strong>${inc.title}</strong><br/>
              <span style="color:#FCA5A5;">${inc.disasterType} · Severity ${inc.severity}/10</span><br/>
              <span>Est. Affected: ${formatNumber(inc.affectedPopulation)}</span><br/>
              <span style="color:#FCD34D;font-size:11px;">${inc.dataSourceLabel} · ${inc.verificationStatus}</span>
            </div>`
          )
          .addTo(layerGroup);
      }

      for (const z of state.affectedZones) {
        L.marker([z.latitude, z.longitude], {
          icon: createMarkerIcon('#D97706', 'ZN'),
        })
          .bindPopup(
            `<div style="font-size:12px;max-width:220px;">
              <strong>${z.zoneName}</strong><br/>
              <span>Damage: ${z.damageLevel} · Pop: ${formatNumber(z.estimatedPopulation)}</span><br/>
              <span style="color:#FBBF24;">${z.accessStatus}</span>
            </div>`
          )
          .addTo(layerGroup);
      }
    }

    // 3. Fleet Vehicles (Simulated Coordinates unless connected)
    if (layerFilter === 'ALL' || layerFilter === 'FLEET') {
      for (const v of state.vehicles) {
        const bg =
          v.status === 'AVAILABLE'
            ? '#059669'
            : v.status === 'MAINTENANCE'
            ? '#475569'
            : '#2563EB';
        L.marker([v.latitude, v.longitude], {
          icon: createMarkerIcon(bg, 'VH'),
        })
          .bindPopup(
            `<div style="font-size:12px;">
              <strong>${v.callsign}</strong> (${v.vehicleType})<br/>
              <span>Status: ${v.status} · Cap: ${formatNumber(v.capacityUnits)}</span><br/>
              <span style="color:#FCD34D;font-size:11px;">${
                v.isSimulatedLocation ? 'SIMULATED COORDINATES' : 'VERIFIED GPS'
              }</span>
            </div>`
          )
          .addTo(layerGroup);
      }
    }

    // 4. Candidate / Disrupted Routes
    if (layerFilter === 'ALL' || layerFilter === 'ROUTES') {
      for (const r of state.routeAssessments) {
        if (!r.waypoints || r.waypoints.length < 2) continue;
        const routeColor =
          r.routeLabel === 'REPORTED DISRUPTION'
            ? '#EF4444'
            : r.routeLabel === 'UNVERIFIED ROAD CONDITION'
            ? '#F59E0B'
            : '#22D3EE';

        L.polyline(r.waypoints, {
          color: routeColor,
          weight: 3.5,
          dashArray: '8 6',
          opacity: 0.9,
        })
          .bindPopup(
            `<div style="font-size:12px;max-width:250px;">
              <strong>${r.routeLabel}</strong><br/>
              <span>${r.originName} &rarr; ${r.destinationName}</span><br/>
              <span>Distance: ${r.distanceKm} km · Est: ${r.estimatedDurationMins ?? 'N/A'} mins</span><br/>
              <span style="color:#FCD34D;font-size:11px;">${r.disruptionNotes}</span>
            </div>`
          )
          .addTo(layerGroup);
      }
    }

    return () => {
      layerGroup.remove();
    };
  }, [state, layerFilter]);

  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-semibold text-white">Live Operations Map</h2>
          <p className="text-xs text-slate-400">
            OpenStreetMap geospatial view · Source:{' '}
            <span className="font-mono text-amber-300">
              {state.mode === 'CONNECTED' ? 'SUPABASE + SIMULATED TELEMETRY' : 'SIMULATED DATA (DEMO MODE)'}
            </span>{' '}
            · Updated {formatTimestamp(lastUpdated)}
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-md border border-[#1E3252] bg-[#0F1A2E] p-1">
          {(['ALL', 'INCIDENTS', 'FLEET', 'ROUTES'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setLayerFilter(tab)}
              className={`rounded px-2.5 py-1.5 text-xs font-medium transition-colors ${
                layerFilter === tab ? 'bg-cyan-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Map Viewport */}
      <div className="overflow-hidden rounded-lg border border-[#1E3252] bg-[#0F1A2E]">
        <div ref={mapContainerRef} className="h-[520px] w-full" />
      </div>

      {/* Explicit Legend & Safety Notice */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#1E3252] bg-[#0F1A2E] px-5 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-5">
          <span className="inline-flex items-center gap-2 text-slate-200">
            <span className="inline-block h-3 w-3 rounded-xs bg-[#DC2626]" />
            <span>IN — Incident</span>
          </span>
          <span className="inline-flex items-center gap-2 text-slate-200">
            <span className="inline-block h-3 w-3 rounded-xs bg-[#D97706]" />
            <span>ZN — Relief Camp / Affected Zone</span>
          </span>
          <span className="inline-flex items-center gap-2 text-slate-200">
            <span className="inline-block h-3 w-3 rounded-xs bg-[#0891B2]" />
            <span>WH — Supply Warehouse</span>
          </span>
          <span className="inline-flex items-center gap-2 text-slate-200">
            <span className="inline-block h-3 w-3 rounded-xs bg-[#059669]" />
            <span>VH — Fleet Vehicle (Simulated)</span>
          </span>
          <span className="inline-flex items-center gap-2 text-slate-200">
            <span className="inline-block h-0.5 w-5 border-t-2 border-dashed border-cyan-400" />
            <span>Candidate / Disrupted Route</span>
          </span>
        </div>
        <span className="text-[11px] text-amber-300">
          Routes represent algorithmic estimates only; verify road safety with local authorities.
        </span>
      </div>
    </div>
  );
}
