import { isSupabaseConfigured, supabase } from '../services/supabase';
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
  isDemo?: boolean;
}): Promise<OrchestrationResponse> {
  if (isSupabaseConfigured && supabase && !params.isDemo) {
    const { data, error } = await supabase.functions.invoke('coordinate-mission', {
      body: { incidentId: params.incident.id },
    });
    if (error) {
      throw new Error(error.message || 'Supabase coordinate-mission Edge Function failed.');
    }
    const rawMission = data?.mission ?? {};
    return {
      mission: {
        id: rawMission.id,
        missionCode: rawMission.mission_code,
        incidentId: rawMission.incident_id,
        incidentTitle: params.incident.title,
        destinationName: rawMission.destination_name,
        destinationLat: rawMission.destination_lat,
        destinationLng: rawMission.destination_lng,
        recommendedVehicleId: rawMission.recommended_vehicle_id,
        recommendedVehicleCallsign: data?.recommendedVehicle?.callsign ?? null,
        recommendedVehicleType: data?.recommendedVehicle?.vehicle_type ?? null,
        priority: rawMission.priority,
        approvalStatus: rawMission.approval_status,
        estimatedDurationMins: rawMission.estimated_duration_mins,
        distanceKm: rawMission.distance_km ? Number(rawMission.distance_km) : null,
        items: [],
        routeAssessment: null,
        aiSummary: rawMission.ai_summary,
        executionMode: rawMission.execution_mode ?? 'RULE-BASED FALLBACK',
        dataSourceLabel: rawMission.data_source_label ?? 'AI GENERATED',
        createdAt: rawMission.created_at,
        updatedAt: rawMission.updated_at,
      },
      logs: [],
      weather: null,
      executionMode: rawMission.execution_mode ?? 'RULE-BASED FALLBACK',
      warnings: data?.notice ? [data.notice] : [],
    };
  }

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

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 405) {
      throw new Error(
        'HTTP 405: AI coordination endpoint is not hosted on this static server. Configure Supabase Edge Functions or run the Express server.'
      );
    }
    throw new Error(data?.error || `Mission coordination failed (${response.status}).`);
  }

  return data as OrchestrationResponse;
}
