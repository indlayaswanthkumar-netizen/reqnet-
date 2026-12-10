import type {
  AgentLogEntry,
  ExecutionMode,
  Incident,
  Mission,
  MissionItem,
  RouteAssessment,
} from '../types/resqnet';
import type { DisasterAgentOutput } from './disaster.agent';
import type { FleetAgentOutput } from './fleet.agent';
import type { ReliefAgentOutput } from './relief.agent';
import type { RouteAgentOutput } from './route.agent';
import type { SupplyAgentOutput } from './supply.agent';

export interface CoordinatorSynthesisInput {
  incident: Incident;
  disaster: DisasterAgentOutput;
  supply: SupplyAgentOutput;
  fleet: FleetAgentOutput;
  route: RouteAgentOutput;
  relief: ReliefAgentOutput;
  executionMode: ExecutionMode;
  agentErrors: string[];
}

export function synthesizeProposedMission(input: CoordinatorSynthesisInput): {
  mission: Mission;
  log: Omit<AgentLogEntry, 'id' | 'missionId'>;
} {
  const started = performance.now();
  const now = new Date().toISOString();
  const missionId = crypto.randomUUID();
  const missionCode = `MSN-${now.slice(2, 10).replace(/-/g, '')}-${Math.floor(
    100 + Math.random() * 900
  )}`;

  const items: MissionItem[] = input.supply.lines
    .filter((l) => l.requiredQuantity > 0)
    .slice(0, 6)
    .map((l) => ({
      id: crypto.randomUUID(),
      inventoryId: l.inventoryId,
      itemName: l.itemName,
      category: l.category,
      requiredQuantity: l.requiredQuantity,
      allocatedQuantity: l.allocatableQuantity,
      shortageQuantity: l.shortageQuantity,
      unit: l.unit,
    }));

  const routeAssessment: RouteAssessment = {
    id: crypto.randomUUID(),
    missionId,
    incidentId: input.incident.id,
    originName: input.route.originName,
    originLat: input.route.originLat,
    originLng: input.route.originLng,
    destinationName: input.route.destinationName,
    destinationLat: input.route.destinationLat,
    destinationLng: input.route.destinationLng,
    distanceKm: input.route.distanceKm,
    estimatedDurationMins: input.route.estimatedDurationMins,
    routeLabel: input.route.routeLabel,
    weatherNotes: input.route.weatherNotes,
    disruptionNotes: input.route.disruptionNotes,
    waypoints: input.route.waypoints,
    dataSourceLabel: 'AI GENERATED',
    createdAt: now,
  };

  const errorBanner =
    input.agentErrors.length > 0
      ? ` Notice: ${input.agentErrors.length} agent step(s) fell back to deterministic rules.`
      : '';

  const aiSummary = `${input.disaster.priorityLevel} mission proposal for ${input.incident.locationName} (${input.disaster.affectedPopulationEstimate.toLocaleString()} est. affected). Proposes ${items.length} supply lines (${input.supply.totalAllocatable} allocatable, ${input.supply.totalShortage} short) via ${
    input.fleet.recommendedVehicle?.callsign ?? 'Unassigned Vehicle'
  } along ${input.route.routeLabel} (${input.route.distanceKm} km).${errorBanner} Requires human commander approval before stock deduction or dispatch.`;

  const mission: Mission = {
    id: missionId,
    missionCode,
    incidentId: input.incident.id,
    incidentTitle: input.incident.title,
    destinationName: input.incident.locationName,
    destinationLat: input.incident.latitude,
    destinationLng: input.incident.longitude,
    recommendedVehicleId: input.fleet.recommendedVehicle?.id ?? null,
    recommendedVehicleCallsign: input.fleet.recommendedVehicle?.callsign ?? null,
    recommendedVehicleType: input.fleet.recommendedVehicle?.vehicleType ?? null,
    priority: input.disaster.priorityLevel,
    approvalStatus: 'PROPOSED',
    estimatedDurationMins: input.route.estimatedDurationMins,
    distanceKm: input.route.distanceKm,
    items,
    routeAssessment,
    aiSummary,
    executionMode: input.executionMode,
    dataSourceLabel: 'AI GENERATED',
    createdAt: now,
    updatedAt: now,
  };

  const log: Omit<AgentLogEntry, 'id' | 'missionId'> = {
    incidentId: input.incident.id,
    agentKey: 'coordinator',
    agentName: 'Central Mission Coordinator',
    responsibility:
      'Aggregates all 5 specialist agents, identifies shortages, and prepares a human-approval mission proposal.',
    status: input.executionMode === 'GEMINI_API' ? 'COMPLETED' : 'FALLBACK',
    executionMode: input.executionMode,
    durationMs: Math.max(2, Math.round(performance.now() - started)),
    inputSummary: `Synthesized 5 specialist outputs for ${input.incident.title}`,
    outputSummary: `Generated ${missionCode} (${mission.priority}) awaiting human approval.`,
    structuredOutput: {
      missionCode,
      priority: mission.priority,
      totalShortage: input.supply.totalShortage,
      recommendedVehicle: mission.recommendedVehicleCallsign,
      routeLabel: routeAssessment.routeLabel,
    },
    errorMessage: input.agentErrors.length > 0 ? input.agentErrors.join('; ') : null,
    dataSourceLabel: 'AI GENERATED',
    executedAt: now,
  };

  return { mission, log };
}
