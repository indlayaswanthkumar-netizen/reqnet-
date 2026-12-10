import { isSupabaseConfigured, supabase } from './supabase';
import type {
  AppStatePayload,
  Incident,
  InventoryItem,
  Mission,
  ReliefOrder,
  UserProfile,
  Vehicle,
  WeatherReport,
} from '../types/resqnet';
import type { OrchestrationResponse } from '../agents/orchestrator';

async function parseJsonOrThrow<T>(resp: Response): Promise<T> {
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data?.error || `Request failed (${resp.status})`);
  }
  return data as T;
}

function authHeaders(token: string | null): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export const apiService = {
  async login(
    email: string,
    password: string
  ): Promise<{ user: UserProfile; token: string }> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error || !data.user || !data.session) {
        throw new Error(error?.message || 'Supabase sign-in failed.');
      }
      const { data: profileRow } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', data.user.id)
        .single();
      return {
        token: data.session.access_token,
        user: {
          id: data.user.id,
          email: data.user.email ?? email,
          fullName: profileRow?.full_name ?? 'Operator',
          role: profileRow?.role ?? 'operator',
          organization: profileRow?.organization ?? 'Emergency Logistics Command',
          isDemo: false,
        },
      };
    }

    const resp = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    return parseJsonOrThrow<{ user: UserProfile; token: string }>(resp);
  },

  async register(params: {
    email: string;
    password: string;
    fullName: string;
    organization: string;
  }): Promise<{ user: UserProfile; token: string }> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.auth.signUp({
        email: params.email,
        password: params.password,
        options: {
          data: { full_name: params.fullName, organization: params.organization },
        },
      });
      if (error || !data.user) {
        throw new Error(error?.message || 'Supabase registration failed.');
      }
      if (!data.session) {
        throw new Error('Registration created. Please verify your email before signing in.');
      }
      return {
        token: data.session.access_token,
        user: {
          id: data.user.id,
          email: data.user.email ?? params.email,
          fullName: params.fullName,
          role: 'operator',
          organization: params.organization,
          isDemo: false,
        },
      };
    }

    const resp = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    return parseJsonOrThrow<{ user: UserProfile; token: string }>(resp);
  },

  async startDemoSession(): Promise<{ user: UserProfile; token: string }> {
    const resp = await fetch('/api/auth/demo', { method: 'POST' });
    return parseJsonOrThrow<{ user: UserProfile; token: string }>(resp);
  },

  async restoreSession(token: string): Promise<UserProfile | null> {
    if (isSupabaseConfigured && supabase) {
      const { data } = await supabase.auth.getUser(token);
      if (!data.user) return null;
      const { data: profileRow } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', data.user.id)
        .single();
      return {
        id: data.user.id,
        email: data.user.email ?? '',
        fullName: profileRow?.full_name ?? 'Operator',
        role: profileRow?.role ?? 'operator',
        organization: profileRow?.organization ?? 'Emergency Logistics Command',
        isDemo: false,
      };
    }

    const resp = await fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    return data.user ?? null;
  },

  async fetchState(forceDemo = false): Promise<AppStatePayload> {
    if (isSupabaseConfigured && supabase && !forceDemo) {
      const [incRes, zoneRes, invRes, vehRes, locRes, ordRes, msnRes, routeRes, logRes, actRes] =
        await Promise.all([
          supabase.from('incidents').select('*').order('created_at', { ascending: false }),
          supabase.from('affected_zones').select('*'),
          supabase.from('inventory').select('*').order('item_name'),
          supabase.from('vehicles').select('*').order('callsign'),
          supabase.from('vehicle_locations').select('*').order('recorded_at', { ascending: false }),
          supabase.from('relief_orders').select('*, relief_order_items(*)').order('created_at', { ascending: false }),
          supabase.from('missions').select('*, mission_items(*)').order('created_at', { ascending: false }),
          supabase.from('route_assessments').select('*').order('created_at', { ascending: false }),
          supabase.from('agent_logs').select('*').order('executed_at', { ascending: false }).limit(60),
          supabase.from('activity_logs').select('*').order('created_at', { ascending: false }).limit(60),
        ]);

      if (incRes.error) throw new Error(incRes.error.message);

      const latestLocByVeh = new Map<string, { latitude: number; longitude: number; location_label: string; is_simulated: boolean }>();
      for (const l of locRes.data ?? []) {
        if (!latestLocByVeh.has(l.vehicle_id)) latestLocByVeh.set(l.vehicle_id, l);
      }

      const incMap = new Map((incRes.data ?? []).map((i) => [i.id, i]));
      const vehMap = new Map((vehRes.data ?? []).map((v) => [v.id, v]));
      const routeByMsn = new Map((routeRes.data ?? []).map((r) => [r.mission_id, r]));

      return {
        mode: 'CONNECTED',
        incidents: (incRes.data ?? []).map((i) => ({
          id: i.id,
          title: i.title,
          disasterType: i.disaster_type,
          locationName: i.location_name,
          latitude: i.latitude,
          longitude: i.longitude,
          severity: i.severity,
          affectedPopulation: i.affected_population,
          description: i.description,
          weatherSummary: i.weather_summary ?? 'Unverified',
          status: i.status,
          dataSourceLabel: i.data_source_label,
          verificationStatus: i.verification_status,
          createdAt: i.created_at,
          updatedAt: i.updated_at,
        })),
        affectedZones: (zoneRes.data ?? []).map((z) => ({
          id: z.id,
          incidentId: z.incident_id,
          zoneName: z.zone_name,
          latitude: z.latitude,
          longitude: z.longitude,
          estimatedPopulation: z.estimated_population,
          damageLevel: z.damage_level,
          accessStatus: z.access_status,
          dataSourceLabel: z.data_source_label,
        })),
        inventory: (invRes.data ?? []).map((inv) => ({
          id: inv.id,
          sku: inv.sku,
          itemName: inv.item_name,
          category: inv.category,
          warehouseName: inv.warehouse_name,
          warehouseLat: inv.warehouse_lat,
          warehouseLng: inv.warehouse_lng,
          availableQuantity: inv.available_quantity,
          reservedQuantity: inv.reserved_quantity,
          minimumThreshold: inv.minimum_threshold,
          unit: inv.unit,
          dataSourceLabel: inv.data_source_label,
          updatedAt: inv.updated_at,
        })),
        vehicles: (vehRes.data ?? []).map((v) => {
          const loc = latestLocByVeh.get(v.id);
          return {
            id: v.id,
            callsign: v.callsign,
            vehicleType: v.vehicle_type,
            capacityUnits: v.capacity_units,
            status: v.status,
            fuelPercent: v.fuel_percent,
            baseLocation: v.base_location,
            assignedMissionId: v.assigned_mission_id,
            latitude: loc?.latitude ?? 13.6288,
            longitude: loc?.longitude ?? 79.4192,
            locationLabel: loc?.location_label ?? v.base_location,
            isSimulatedLocation: loc?.is_simulated ?? true,
            dataSourceLabel: v.data_source_label,
            updatedAt: v.updated_at,
          };
        }),
        reliefOrders: (ordRes.data ?? []).map((o) => ({
          id: o.id,
          incidentId: o.incident_id,
          zoneId: o.zone_id,
          zoneName: o.zone_name,
          requesterName: o.requester_name,
          priority: o.priority,
          status: o.status,
          notes: o.notes ?? '',
          items: (o.relief_order_items ?? []).map((it: Record<string, unknown>) => ({
            id: String(it.id),
            inventoryId: (it.inventory_id as string) ?? null,
            itemName: String(it.item_name),
            category: it.category as InventoryItem['category'],
            requestedQuantity: Number(it.requested_quantity),
            allocatedQuantity: Number(it.allocated_quantity),
            unit: String(it.unit),
          })),
          dataSourceLabel: o.data_source_label,
          createdAt: o.created_at,
          updatedAt: o.updated_at,
        })),
        missions: (msnRes.data ?? []).map((m) => {
          const inc = incMap.get(m.incident_id);
          const veh = m.recommended_vehicle_id ? vehMap.get(m.recommended_vehicle_id) : null;
          const r = routeByMsn.get(m.id);
          return {
            id: m.id,
            missionCode: m.mission_code,
            incidentId: m.incident_id,
            incidentTitle: inc?.title ?? 'Disaster Incident',
            destinationName: m.destination_name,
            destinationLat: m.destination_lat,
            destinationLng: m.destination_lng,
            recommendedVehicleId: m.recommended_vehicle_id,
            recommendedVehicleCallsign: veh?.callsign ?? null,
            recommendedVehicleType: veh?.vehicle_type ?? null,
            priority: m.priority,
            approvalStatus: m.approval_status,
            estimatedDurationMins: m.estimated_duration_mins,
            distanceKm: m.distance_km ? Number(m.distance_km) : null,
            items: (m.mission_items ?? []).map((mi: Record<string, unknown>) => ({
              id: String(mi.id),
              inventoryId: String(mi.inventory_id),
              itemName: String(mi.item_name),
              category: 'Drinking Water',
              requiredQuantity: Number(mi.required_quantity),
              allocatedQuantity: Number(mi.allocated_quantity),
              shortageQuantity: Number(mi.shortage_quantity),
              unit: 'units',
            })),
            routeAssessment: r
              ? {
                  id: r.id,
                  missionId: r.mission_id,
                  incidentId: r.incident_id,
                  originName: r.origin_name,
                  originLat: r.origin_lat,
                  originLng: r.origin_lng,
                  destinationName: r.destination_name,
                  destinationLat: r.destination_lat,
                  destinationLng: r.destination_lng,
                  distanceKm: Number(r.distance_km),
                  estimatedDurationMins: r.estimated_duration_mins,
                  routeLabel: r.route_label,
                  weatherNotes: r.weather_notes ?? '',
                  disruptionNotes: r.disruption_notes ?? '',
                  waypoints: r.waypoints ?? [],
                  dataSourceLabel: r.data_source_label,
                  createdAt: r.created_at,
                }
              : null,
            aiSummary: m.ai_summary,
            executionMode: m.execution_mode,
            dataSourceLabel: m.data_source_label,
            createdAt: m.created_at,
            updatedAt: m.updated_at,
          };
        }),
        routeAssessments: (routeRes.data ?? []).map((r) => ({
          id: r.id,
          missionId: r.mission_id,
          incidentId: r.incident_id,
          originName: r.origin_name,
          originLat: r.origin_lat,
          originLng: r.origin_lng,
          destinationName: r.destination_name,
          destinationLat: r.destination_lat,
          destinationLng: r.destination_lng,
          distanceKm: Number(r.distance_km),
          estimatedDurationMins: r.estimated_duration_mins,
          routeLabel: r.route_label,
          weatherNotes: r.weather_notes ?? '',
          disruptionNotes: r.disruption_notes ?? '',
          waypoints: r.waypoints ?? [],
          dataSourceLabel: r.data_source_label,
          createdAt: r.created_at,
        })),
        agentLogs: (logRes.data ?? []).map((l) => ({
          id: l.id,
          missionId: l.mission_id,
          incidentId: l.incident_id,
          agentKey: 'coordinator',
          agentName: l.agent_name,
          responsibility: '',
          status: l.status,
          executionMode: l.execution_mode,
          durationMs: l.duration_ms,
          inputSummary: l.input_summary,
          outputSummary: l.output_summary,
          structuredOutput: l.structured_output ?? {},
          errorMessage: l.error_message,
          dataSourceLabel: l.data_source_label,
          executedAt: l.executed_at,
        })),
        activityLogs: (actRes.data ?? []).map((a) => ({
          id: a.id,
          actorEmail: a.actor_email ?? 'system',
          actionType: a.action_type,
          entityType: a.entity_type,
          entityId: a.entity_id,
          description: a.description,
          dataSourceLabel: a.data_source_label,
          createdAt: a.created_at,
        })),
      };
    }

    const resp = await fetch('/api/state');
    return parseJsonOrThrow<AppStatePayload>(resp);
  },

  async createIncident(payload: Partial<Incident>, token: string | null): Promise<Incident> {
    const resp = await fetch('/api/incidents', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    const data = await parseJsonOrThrow<{ incident: Incident }>(resp);
    return data.incident;
  },

  async updateIncident(id: string, payload: Partial<Incident>, token: string | null): Promise<Incident> {
    const resp = await fetch(`/api/incidents/${id}`, {
      method: 'PUT',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    const data = await parseJsonOrThrow<{ incident: Incident }>(resp);
    return data.incident;
  },

  async deleteIncident(id: string, token: string | null): Promise<void> {
    const resp = await fetch(`/api/incidents/${id}`, {
      method: 'DELETE',
      headers: authHeaders(token),
    });
    await parseJsonOrThrow<{ deletedId: string }>(resp);
  },

  async createInventoryItem(payload: Partial<InventoryItem>, token: string | null): Promise<InventoryItem> {
    const resp = await fetch('/api/inventory', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    const data = await parseJsonOrThrow<{ item: InventoryItem }>(resp);
    return data.item;
  },

  async updateInventoryItem(id: string, payload: Partial<InventoryItem>, token: string | null): Promise<InventoryItem> {
    const resp = await fetch(`/api/inventory/${id}`, {
      method: 'PUT',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    const data = await parseJsonOrThrow<{ item: InventoryItem }>(resp);
    return data.item;
  },

  async deleteInventoryItem(id: string, token: string | null): Promise<void> {
    const resp = await fetch(`/api/inventory/${id}`, {
      method: 'DELETE',
      headers: authHeaders(token),
    });
    await parseJsonOrThrow<{ deletedId: string }>(resp);
  },

  async createVehicle(payload: Partial<Vehicle>, token: string | null): Promise<Vehicle> {
    const resp = await fetch('/api/vehicles', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    const data = await parseJsonOrThrow<{ vehicle: Vehicle }>(resp);
    return data.vehicle;
  },

  async updateVehicle(id: string, payload: Partial<Vehicle>, token: string | null): Promise<Vehicle> {
    const resp = await fetch(`/api/vehicles/${id}`, {
      method: 'PUT',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    const data = await parseJsonOrThrow<{ vehicle: Vehicle }>(resp);
    return data.vehicle;
  },

  async createReliefOrder(payload: Record<string, unknown>, token: string | null): Promise<ReliefOrder> {
    const resp = await fetch('/api/relief-orders', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    const data = await parseJsonOrThrow<{ order: ReliefOrder }>(resp);
    return data.order;
  },

  async updateReliefOrder(id: string, payload: Partial<ReliefOrder>, token: string | null): Promise<ReliefOrder> {
    const resp = await fetch(`/api/relief-orders/${id}`, {
      method: 'PUT',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    const data = await parseJsonOrThrow<{ order: ReliefOrder }>(resp);
    return data.order;
  },

  async fetchWeather(latitude: number, longitude: number): Promise<WeatherReport> {
    const resp = await fetch('/api/weather', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ latitude, longitude }),
    });
    return parseJsonOrThrow<WeatherReport>(resp);
  },

  async approveMission(
    missionId: string,
    notes: string,
    token: string | null,
    isConnectedMode: boolean
  ): Promise<Mission | null> {
    if (isConnectedMode && supabase) {
      const { error } = await supabase.rpc('approve_mission_tx', {
        p_mission_id: missionId,
        p_notes: notes,
      });
      if (error) throw new Error(error.message);
      return null;
    }

    const resp = await fetch(`/api/missions/${missionId}/approve`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ notes }),
    });
    const data = await parseJsonOrThrow<{ mission: Mission }>(resp);
    return data.mission;
  },

  async rejectMission(
    missionId: string,
    notes: string,
    token: string | null,
    isConnectedMode: boolean
  ): Promise<Mission | null> {
    if (isConnectedMode && supabase) {
      const { error } = await supabase.rpc('reject_mission_tx', {
        p_mission_id: missionId,
        p_notes: notes,
      });
      if (error) throw new Error(error.message);
      return null;
    }

    const resp = await fetch(`/api/missions/${missionId}/reject`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ notes }),
    });
    const data = await parseJsonOrThrow<{ mission: Mission }>(resp);
    return data.mission;
  },

  async runSingleAgent(agentName: string, payload: unknown, token: string | null) {
    const resp = await fetch('/api/ai-agent', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ agentName, payload }),
    });
    return parseJsonOrThrow<OrchestrationResponse>(resp);
  },
};
