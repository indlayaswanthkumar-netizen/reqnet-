import type { AgentLogEntry, Incident, Vehicle } from '../types/resqnet';
import { haversineDistanceKm } from '../utils/formatters';

export interface FleetAgentInput {
  incident: Incident;
  vehicles: Vehicle[];
  totalRequiredUnits: number;
}

export interface FleetAgentOutput {
  availableCount: number;
  recommendedVehicle: Vehicle | null;
  candidateVehicles: Array<{
    id: string;
    callsign: string;
    vehicleType: string;
    capacityUnits: number;
    distanceKm: number;
    fuelPercent: number | null;
  }>;
  allocationBlockedReason: string | null;
  trackingNote: string;
}

export function runFleetCoordinationRuleBased(
  input: FleetAgentInput
): { output: FleetAgentOutput; log: Omit<AgentLogEntry, 'id' | 'missionId'> } {
  const started = performance.now();
  const { incident, vehicles, totalRequiredUnits } = input;

  // Prevent double allocation: strictly require status === AVAILABLE and assignedMissionId === null
  const eligible = vehicles
    .filter((v) => v.status === 'AVAILABLE' && v.assignedMissionId === null)
    .map((v) => {
      const dist = haversineDistanceKm(
        v.latitude,
        v.longitude,
        incident.latitude,
        incident.longitude
      );
      // Prefer flood-capable vehicles for Flood/Cyclone, otherwise highest capacity fit
      const terrainBonus =
        (incident.disasterType === 'Flood' || incident.disasterType === 'Cyclone') &&
        (v.vehicleType === 'Rescue Boat' ||
          v.vehicleType === 'Water Tanker' ||
          v.vehicleType === 'Heavy Relief Truck')
          ? 1.25
          : 1;
      const fitScore =
        (Math.min(v.capacityUnits, Math.max(totalRequiredUnits, 1)) * terrainBonus) /
        Math.max(dist, 5);
      return { vehicle: v, dist, fitScore };
    })
    .sort((a, b) => b.fitScore - a.fitScore);

  const recommendedVehicle = eligible[0]?.vehicle ?? null;
  const allocationBlockedReason =
    eligible.length === 0
      ? 'No AVAILABLE unassigned vehicles found in fleet registry.'
      : null;

  const output: FleetAgentOutput = {
    availableCount: eligible.length,
    recommendedVehicle,
    candidateVehicles: eligible.map((e) => ({
      id: e.vehicle.id,
      callsign: e.vehicle.callsign,
      vehicleType: e.vehicle.vehicleType,
      capacityUnits: e.vehicle.capacityUnits,
      distanceKm: e.dist,
      fuelPercent: e.vehicle.fuelPercent,
    })),
    allocationBlockedReason,
    trackingNote: recommendedVehicle?.isSimulatedLocation
      ? 'SIMULATED COORDINATES — Vehicle telemetry is using demo staging coordinates.'
      : 'Vehicle coordinates verified from operational registry.',
  };

  return {
    output,
    log: {
      incidentId: incident.id,
      agentKey: 'fleet',
      agentName: 'Fleet Coordination Agent',
      responsibility:
        'Selects AVAILABLE unassigned vehicles by payload capacity and proximity without double allocation.',
      status: 'FALLBACK',
      executionMode: 'RULE-BASED FALLBACK',
      durationMs: Math.max(1, Math.round(performance.now() - started)),
      inputSummary: `${vehicles.length} fleet assets checked for payload ~${totalRequiredUnits} units`,
      outputSummary: recommendedVehicle
        ? `Recommended ${recommendedVehicle.callsign} (${recommendedVehicle.vehicleType}, cap ${recommendedVehicle.capacityUnits})`
        : 'No available vehicle could be recommended',
      structuredOutput: output as unknown as Record<string, unknown>,
      errorMessage: null,
      dataSourceLabel: 'AI GENERATED',
      executedAt: new Date().toISOString(),
    },
  };
}
