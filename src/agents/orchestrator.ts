import type {
  AffectedZone,
  AgentLogEntry,
  Incident,
  InventoryItem,
  Mission,
  ReliefOrder,
  Vehicle,
  WeatherReport,
} from '../types/resqnet';

export interface OrchestrationResponse {
  mission: Mission;
  logs: AgentLogEntry[];
  weather: WeatherReport | null;
  executionMode: 'GEMINI_API' | 'RULE-BASED FALLBACK';
  warnings: string[];
}

export async function executeMissionOrchestration(params: {
  incident: Incident;
  zones: AffectedZone[];
  inventory: InventoryItem[];
  vehicles: Vehicle[];
  reliefOrders: ReliefOrder[];
  token: string | null;
}): Promise<OrchestrationResponse> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (params.token) {
    headers.Authorization = `Bearer ${params.token}`;
  }

  const response = await fetch('/api/coordinate-mission', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      incidentId: params.incident.id,
      incident: params.incident,
      zones: params.zones,
      inventory: params.inventory,
      vehicles: params.vehicles,
      reliefOrders: params.reliefOrders,
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.error || 'Mission coordination failed on server.');
  }

  return data as OrchestrationResponse;
}
