import type {
  AffectedZone,
  AgentLogEntry,
  Incident,
  PriorityLevel,
  WeatherReport,
} from '../types/resqnet';

export interface DisasterAgentInput {
  incident: Incident;
  zones: AffectedZone[];
  weather?: WeatherReport | null;
}

export interface DisasterAgentOutput {
  disasterClassification: string;
  severityScore: number;
  affectedPopulationEstimate: number;
  priorityLevel: PriorityLevel;
  prioritizedZones: Array<{ zoneName: string; damageLevel: string; estimatedPopulation: number }>;
  recommendedResponse: string[];
  caveat: string;
}

export function runDisasterIntelligenceRuleBased(
  input: DisasterAgentInput
): { output: DisasterAgentOutput; log: Omit<AgentLogEntry, 'id' | 'missionId'> } {
  const started = performance.now();
  const { incident, zones, weather } = input;

  const weatherSeverityBoost =
    weather && (weather.precipitationMm > 10 || weather.windSpeedKmh > 55) ? 1 : 0;
  const severityScore = Math.min(10, Math.max(1, incident.severity + weatherSeverityBoost));

  const priorityLevel: PriorityLevel =
    severityScore >= 8 ? 'CRITICAL' : severityScore >= 6 ? 'HIGH' : severityScore >= 4 ? 'MEDIUM' : 'LOW';

  const damageRank: Record<string, number> = { SEVERE: 4, HIGH: 3, MODERATE: 2, LOW: 1 };
  const prioritizedZones = [...zones]
    .sort((a, b) => (damageRank[b.damageLevel] ?? 0) - (damageRank[a.damageLevel] ?? 0))
    .map((z) => ({
      zoneName: z.zoneName,
      damageLevel: z.damageLevel,
      estimatedPopulation: z.estimatedPopulation,
    }));

  const recommendedResponse = [
    `Classify incident as ${incident.disasterType} (${priorityLevel} response tier, severity ${severityScore}/10).`,
    prioritizedZones.length > 0
      ? `Prioritize relief convoy staging for ${prioritizedZones[0].zoneName} (${prioritizedZones[0].damageLevel} damage).`
      : `Stage primary assessment unit near ${incident.locationName}.`,
    'Verify field damage reports with local district coordinators before dispatching heavy assets.',
  ];

  const output: DisasterAgentOutput = {
    disasterClassification: `${incident.disasterType} — ${incident.verificationStatus} Assessment`,
    severityScore,
    affectedPopulationEstimate: incident.affectedPopulation,
    priorityLevel,
    prioritizedZones,
    recommendedResponse,
    caveat: 'ESTIMATE ONLY — Based on reported description and simulated/unverified baseline; not a verified field survey.',
  };

  return {
    output,
    log: {
      incidentId: incident.id,
      agentKey: 'disaster',
      agentName: 'Disaster Intelligence Agent',
      responsibility:
        'Evaluates disaster type, severity (1–10), population impact, and affected zone priorities.',
      status: 'FALLBACK',
      executionMode: 'RULE-BASED FALLBACK',
      durationMs: Math.max(1, Math.round(performance.now() - started)),
      inputSummary: `${incident.disasterType} at ${incident.locationName}, reported pop. ${incident.affectedPopulation}`,
      outputSummary: `Classified ${priorityLevel} (Severity ${severityScore}/10). ${prioritizedZones.length} zones ranked.`,
      structuredOutput: output as unknown as Record<string, unknown>,
      errorMessage: null,
      dataSourceLabel: 'AI GENERATED',
      executedAt: new Date().toISOString(),
    },
  };
}
