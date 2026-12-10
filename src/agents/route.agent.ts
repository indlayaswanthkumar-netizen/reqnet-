import type {
  AffectedZone,
  AgentLogEntry,
  Incident,
  InventoryItem,
  RouteLabel,
  WeatherReport,
} from '../types/resqnet';
import { haversineDistanceKm } from '../utils/formatters';

export interface RouteAgentInput {
  incident: Incident;
  zones: AffectedZone[];
  inventory: InventoryItem[];
  weather?: WeatherReport | null;
}

export interface RouteAgentOutput {
  originName: string;
  originLat: number;
  originLng: number;
  destinationName: string;
  destinationLat: number;
  destinationLng: number;
  distanceKm: number;
  estimatedDurationMins: number | null;
  routeLabel: RouteLabel;
  weatherNotes: string;
  disruptionNotes: string;
  waypoints: [number, number][];
  safetyDisclaimer: string;
}

export function runRouteIntelligenceRuleBased(
  input: RouteAgentInput
): { output: RouteAgentOutput; log: Omit<AgentLogEntry, 'id' | 'missionId'> } {
  const started = performance.now();
  const { incident, zones, inventory, weather } = input;

  // Choose closest stocked depot
  const hubs = inventory.filter((i) => i.availableQuantity > 0);
  const sortedHubs = (hubs.length > 0 ? hubs : inventory)
    .map((h) => ({
      name: h.warehouseName,
      lat: h.warehouseLat,
      lng: h.warehouseLng,
      dist: haversineDistanceKm(h.warehouseLat, h.warehouseLng, incident.latitude, incident.longitude),
    }))
    .sort((a, b) => a.dist - b.dist);

  const origin = sortedHubs[0] ?? {
    name: 'Tirupati Central Logistics Hub',
    lat: 13.6288,
    lng: 79.4192,
    dist: haversineDistanceKm(13.6288, 79.4192, incident.latitude, incident.longitude),
  };

  // Apply realistic road curvature multiplier (1.28x geodesic distance)
  const roadDistanceKm = Number((origin.dist * 1.28).toFixed(2));
  const hasDisruption = zones.some((z) => z.accessStatus === 'REPORTED DISRUPTION');
  const hasUnverified = zones.some((z) => z.accessStatus === 'UNVERIFIED ROAD CONDITION');

  const routeLabel: RouteLabel = hasDisruption
    ? 'REPORTED DISRUPTION'
    : hasUnverified
    ? 'UNVERIFIED ROAD CONDITION'
    : 'CANDIDATE ROUTE';

  const avgSpeedKmh = hasDisruption ? 28 : 42;
  const estimatedDurationMins =
    roadDistanceKm > 0 ? Math.max(20, Math.round((roadDistanceKm / avgSpeedKmh) * 60)) : null;

  const midLat = Number(((origin.lat + incident.latitude) / 2 + 0.04).toFixed(4));
  const midLng = Number(((origin.lng + incident.longitude) / 2 - 0.03).toFixed(4));

  const weatherNotes = weather
    ? `${weather.conditionSummary} (${weather.windSpeedKmh} km/h wind, ${weather.precipitationMm} mm precip · ${weather.dataSourceLabel})`
    : `${incident.weatherSummary} (No live telemetry feed connected)`;

  const disruptionNotes = hasDisruption
    ? 'REPORTED DISRUPTION on local feeder zones. Verify culvert/bridge clearance with district police before convoy movement.'
    : 'UNVERIFIED ROAD CONDITION — Live traffic and road-closure telemetry not available; ground scout verification required.';

  const output: RouteAgentOutput = {
    originName: origin.name,
    originLat: origin.lat,
    originLng: origin.lng,
    destinationName: incident.locationName,
    destinationLat: incident.latitude,
    destinationLng: incident.longitude,
    distanceKm: roadDistanceKm,
    estimatedDurationMins,
    routeLabel,
    weatherNotes,
    disruptionNotes,
    waypoints: [
      [origin.lat, origin.lng],
      [midLat, midLng],
      [incident.latitude, incident.longitude],
    ],
    safetyDisclaimer:
      'Algorithmic candidate path only. Never assume a route is physically passable without ground verification.',
  };

  return {
    output,
    log: {
      incidentId: incident.id,
      agentKey: 'route',
      agentName: 'Route Intelligence Agent',
      responsibility:
        'Evaluates hub-to-incident distances, weather disruptions, and labels unverified road conditions.',
      status: 'FALLBACK',
      executionMode: 'RULE-BASED FALLBACK',
      durationMs: Math.max(1, Math.round(performance.now() - started)),
      inputSummary: `${origin.name} -> ${incident.locationName} (${zones.length} zone access checks)`,
      outputSummary: `${routeLabel}: ${roadDistanceKm} km, est. ${estimatedDurationMins ?? 'N/A'} mins`,
      structuredOutput: output as unknown as Record<string, unknown>,
      errorMessage: null,
      dataSourceLabel: 'AI GENERATED',
      executedAt: new Date().toISOString(),
    },
  };
}
