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

export interface RegisterResult {
  user: UserProfile | null;
  token: string | null;
  requiresEmailVerification: boolean;
  message: string;
}

async function parseJsonOrThrow<T>(resp: Response): Promise<T> {
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    if (resp.status === 405) {
      throw new Error(
        'HTTP 405: Registration API endpoint does not accept POST on this static host. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to use Supabase Auth, or run the full-stack server (npm run dev).'
      );
    }
    throw new Error(data?.error || `Request failed (${resp.status})`);
  }
  return data as T;
}

function authHeaders(token: string | null): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

function useSupabase(isDemo = false): boolean {
  return Boolean(isSupabaseConfigured && supabase && !isDemo);
}

export const apiService = {
  async login(
    email: string,
    password: string
  ): Promise<{ user: UserProfile; token: string }> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error || !data.user || !data.session) {
        throw new Error(error?.message || 'Invalid email or password.');
      }
      const { data: profileRow } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', data.user.id)
        .maybeSingle();

      const meta = (data.user.user_metadata ?? {}) as Record<string, unknown>;
      return {
        token: data.session.access_token,
        user: {
          id: data.user.id,
          email: data.user.email ?? email.trim(),
          fullName:
            (profileRow?.full_name as string | undefined) ??
            (meta.full_name as string | undefined) ??
            'Operator',
          role: (profileRow?.role as UserProfile['role'] | undefined) ?? 'operator',
          organization:
            (profileRow?.organization as string | undefined) ??
            (meta.organization as string | undefined) ??
            'Emergency Logistics Command',
          isDemo: false,
        },
      };
    }

    const resp = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim(), password }),
    });
    return parseJsonOrThrow<{ user: UserProfile; token: string }>(resp);
  },

  async register(params: {
    email: string;
    password: string;
    fullName: string;
    organization: string;
  }): Promise<RegisterResult> {
    if (isSupabaseConfigured && supabase) {
      const cleanEmail = params.email.trim();
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password: params.password,
        options: {
          data: {
            full_name: params.fullName.trim(),
            organization: params.organization.trim(),
          },
        },
      });

      if (error) {
        throw new Error(error.message || 'Supabase registration failed.');
      }
      if (!data.user) {
        throw new Error('Supabase did not return a user record during registration.');
      }
      if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        throw new Error('An account with this email already exists. Please sign in instead.');
      }

      if (!data.session) {
        return {
          user: null,
          token: null,
          requiresEmailVerification: true,
          message:
            'Registration successful! Check your email inbox to confirm your account, then sign in.',
        };
      }

      return {
        token: data.session.access_token,
        requiresEmailVerification: false,
        message: 'Account created and signed in via Supabase.',
        user: {
          id: data.user.id,
          email: data.user.email ?? cleanEmail,
          fullName: params.fullName.trim(),
          role: 'operator',
          organization: params.organization.trim(),
          isDemo: false,
        },
      };
    }

    const resp = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: params.email.trim(),
        password: params.password,
        fullName: params.fullName.trim(),
        organization: params.organization.trim(),
      }),
    });
    const data = await parseJsonOrThrow<{ user: UserProfile; token: string }>(resp);
    return {
      user: data.user,
      token: data.token,
      requiresEmailVerification: false,
      message: 'Operator account created and signed in.',
    };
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
        .maybeSingle();
      const meta = (data.user.user_metadata ?? {}) as Record<string, unknown>;
      return {
        id: data.user.id,
        email: data.user.email ?? '',
        fullName:
          (profileRow?.full_name as string | undefined) ??
          (meta.full_name as string | undefined) ??
          'Operator',
        role: (profileRow?.role as UserProfile['role'] | undefined) ?? 'operator',
        organization:
          (profileRow?.organization as string | undefined) ??
          (meta.organization as string | undefined) ??
          'Emergency Logistics Command',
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
    if (useSupabase(forceDemo) && supabase) {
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

  async createIncident(payload: Partial<Incident>, token: string | null, isDemo = false): Promise<Incident> {
    if (useSupabase(isDemo) && supabase) {
      const { data, error } = await supabase
        .from('incidents')
        .insert({
          title: payload.title,
          disaster_type: payload.disasterType,
          location_name: payload.locationName,
          latitude: payload.latitude,
          longitude: payload.longitude,
          severity: payload.severity,
          affected_population: payload.affectedPopulation,
          description: payload.description,
          weather_summary: payload.weatherSummary ?? 'Unverified local conditions',
          status: payload.status ?? 'ACTIVE',
          data_source_label: 'UNVERIFIED',
          verification_status: 'UNVERIFIED',
        })
        .select()
        .single();
      if (error || !data) throw new Error(error?.message || 'Failed to create incident in Supabase.');
      return {
        id: data.id,
        title: data.title,
        disasterType: data.disaster_type,
        locationName: data.location_name,
        latitude: data.latitude,
        longitude: data.longitude,
        severity: data.severity,
        affectedPopulation: data.affected_population,
        description: data.description,
        weatherSummary: data.weather_summary ?? 'Unverified',
        status: data.status,
        dataSourceLabel: data.data_source_label,
        verificationStatus: data.verification_status,
        createdAt: data.created_at,
        updatedAt: data.updated_at,
      };
    }

    const resp = await fetch('/api/incidents', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    const data = await parseJsonOrThrow<{ incident: Incident }>(resp);
    return data.incident;
  },

  async updateIncident(id: string, payload: Partial<Incident>, token: string | null, isDemo = false): Promise<Incident> {
    if (useSupabase(isDemo) && supabase) {
      const { data, error } = await supabase
        .from('incidents')
        .update({
          title: payload.title,
          disaster_type: payload.disasterType,
          location_name: payload.locationName,
          latitude: payload.latitude,
          longitude: payload.longitude,
          severity: payload.severity,
          affected_population: payload.affectedPopulation,
          description: payload.description,
          status: payload.status,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select()
        .single();
      if (error || !data) throw new Error(error?.message || 'Failed to update incident in Supabase.');
      return {
        id: data.id,
        title: data.title,
        disasterType: data.disaster_type,
        locationName: data.location_name,
        latitude: data.latitude,
        longitude: data.longitude,
        severity: data.severity,
        affectedPopulation: data.affected_population,
        description: data.description,
        weatherSummary: data.weather_summary ?? 'Unverified',
        status: data.status,
        dataSourceLabel: data.data_source_label,
        verificationStatus: data.verification_status,
        createdAt: data.created_at,
        updatedAt: data.updated_at,
      };
    }

    const resp = await fetch(`/api/incidents/${id}`, {
      method: 'PUT',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    const data = await parseJsonOrThrow<{ incident: Incident }>(resp);
    return data.incident;
  },

  async deleteIncident(id: string, token: string | null, isDemo = false): Promise<void> {
    if (useSupabase(isDemo) && supabase) {
      const { error } = await supabase.from('incidents').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }

    const resp = await fetch(`/api/incidents/${id}`, {
      method: 'DELETE',
      headers: authHeaders(token),
    });
    await parseJsonOrThrow<{ deletedId: string }>(resp);
  },

  async createInventoryItem(payload: Partial<InventoryItem>, token: string | null, isDemo = false): Promise<InventoryItem> {
    if (useSupabase(isDemo) && supabase) {
      const { data, error } = await supabase
        .from('inventory')
        .insert({
          sku: payload.sku,
          item_name: payload.itemName,
          category: payload.category,
          warehouse_name: payload.warehouseName,
          warehouse_lat: payload.warehouseLat,
          warehouse_lng: payload.warehouseLng,
          available_quantity: payload.availableQuantity,
          reserved_quantity: 0,
          minimum_threshold: payload.minimumThreshold,
          unit: payload.unit ?? 'units',
          data_source_label: 'VERIFIED',
        })
        .select()
        .single();
      if (error || !data) throw new Error(error?.message || 'Failed to add supply item in Supabase.');
      return {
        id: data.id,
        sku: data.sku,
        itemName: data.item_name,
        category: data.category,
        warehouseName: data.warehouse_name,
        warehouseLat: data.warehouse_lat,
        warehouseLng: data.warehouse_lng,
        availableQuantity: data.available_quantity,
        reservedQuantity: data.reserved_quantity,
        minimumThreshold: data.minimum_threshold,
        unit: data.unit,
        dataSourceLabel: data.data_source_label,
        updatedAt: data.updated_at,
      };
    }

    const resp = await fetch('/api/inventory', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    const data = await parseJsonOrThrow<{ item: InventoryItem }>(resp);
    return data.item;
  },

  async updateInventoryItem(id: string, payload: Partial<InventoryItem>, token: string | null, isDemo = false): Promise<InventoryItem> {
    if (useSupabase(isDemo) && supabase) {
      const { data, error } = await supabase
        .from('inventory')
        .update({
          item_name: payload.itemName,
          category: payload.category,
          warehouse_name: payload.warehouseName,
          available_quantity: payload.availableQuantity,
          minimum_threshold: payload.minimumThreshold,
          unit: payload.unit,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select()
        .single();
      if (error || !data) throw new Error(error?.message || 'Failed to update inventory in Supabase.');
      return {
        id: data.id,
        sku: data.sku,
        itemName: data.item_name,
        category: data.category,
        warehouseName: data.warehouse_name,
        warehouseLat: data.warehouse_lat,
        warehouseLng: data.warehouse_lng,
        availableQuantity: data.available_quantity,
        reservedQuantity: data.reserved_quantity,
        minimumThreshold: data.minimum_threshold,
        unit: data.unit,
        dataSourceLabel: data.data_source_label,
        updatedAt: data.updated_at,
      };
    }

    const resp = await fetch(`/api/inventory/${id}`, {
      method: 'PUT',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    const data = await parseJsonOrThrow<{ item: InventoryItem }>(resp);
    return data.item;
  },

  async deleteInventoryItem(id: string, token: string | null, isDemo = false): Promise<void> {
    if (useSupabase(isDemo) && supabase) {
      const { error } = await supabase.from('inventory').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }

    const resp = await fetch(`/api/inventory/${id}`, {
      method: 'DELETE',
      headers: authHeaders(token),
    });
    await parseJsonOrThrow<{ deletedId: string }>(resp);
  },

  async createVehicle(payload: Partial<Vehicle>, token: string | null, isDemo = false): Promise<Vehicle> {
    if (useSupabase(isDemo) && supabase) {
      const { data, error } = await supabase
        .from('vehicles')
        .insert({
          callsign: payload.callsign,
          vehicle_type: payload.vehicleType,
          capacity_units: payload.capacityUnits,
          fuel_percent: payload.fuelPercent,
          base_location: payload.baseLocation,
          status: 'AVAILABLE',
          data_source_label: 'VERIFIED',
        })
        .select()
        .single();
      if (error || !data) throw new Error(error?.message || 'Failed to register vehicle in Supabase.');
      await supabase.from('vehicle_locations').insert({
        vehicle_id: data.id,
        latitude: payload.latitude ?? 13.6288,
        longitude: payload.longitude ?? 79.4192,
        location_label: payload.baseLocation ?? 'Staging Hub',
        is_simulated: true,
      });
      return {
        id: data.id,
        callsign: data.callsign,
        vehicleType: data.vehicle_type,
        capacityUnits: data.capacity_units,
        status: data.status,
        fuelPercent: data.fuel_percent,
        baseLocation: data.base_location,
        assignedMissionId: data.assigned_mission_id,
        latitude: payload.latitude ?? 13.6288,
        longitude: payload.longitude ?? 79.4192,
        locationLabel: data.base_location,
        isSimulatedLocation: true,
        dataSourceLabel: data.data_source_label,
        updatedAt: data.updated_at,
      };
    }

    const resp = await fetch('/api/vehicles', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    const data = await parseJsonOrThrow<{ vehicle: Vehicle }>(resp);
    return data.vehicle;
  },

  async updateVehicle(id: string, payload: Partial<Vehicle>, token: string | null, isDemo = false): Promise<Vehicle> {
    if (useSupabase(isDemo) && supabase) {
      const { data, error } = await supabase
        .from('vehicles')
        .update({
          status: payload.status,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select()
        .single();
      if (error || !data) throw new Error(error?.message || 'Failed to update vehicle in Supabase.');
      return {
        id: data.id,
        callsign: data.callsign,
        vehicleType: data.vehicle_type,
        capacityUnits: data.capacity_units,
        status: data.status,
        fuelPercent: data.fuel_percent,
        baseLocation: data.base_location,
        assignedMissionId: data.assigned_mission_id,
        latitude: 13.6288,
        longitude: 79.4192,
        locationLabel: data.base_location,
        isSimulatedLocation: true,
        dataSourceLabel: data.data_source_label,
        updatedAt: data.updated_at,
      };
    }

    const resp = await fetch(`/api/vehicles/${id}`, {
      method: 'PUT',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    const data = await parseJsonOrThrow<{ vehicle: Vehicle }>(resp);
    return data.vehicle;
  },

  async createReliefOrder(payload: Record<string, unknown>, token: string | null, isDemo = false): Promise<ReliefOrder> {
    if (useSupabase(isDemo) && supabase) {
      const { data: ord, error } = await supabase
        .from('relief_orders')
        .insert({
          incident_id: payload.incidentId,
          zone_name: payload.zoneName,
          requester_name: payload.requesterName,
          priority: payload.priority,
          notes: payload.notes,
          status: 'PENDING',
          data_source_label: 'UNVERIFIED',
        })
        .select()
        .single();
      if (error || !ord) throw new Error(error?.message || 'Failed to create relief order in Supabase.');

      const items = (payload.items as Array<Record<string, unknown>>) ?? [];
      if (items.length > 0) {
        await supabase.from('relief_order_items').insert(
          items.map((it) => ({
            order_id: ord.id,
            inventory_id: it.inventoryId ?? null,
            item_name: it.itemName,
            category: it.category,
            requested_quantity: it.requestedQuantity,
            allocated_quantity: 0,
            unit: it.unit ?? 'units',
          }))
        );
      }

      return {
        id: ord.id,
        incidentId: ord.incident_id,
        zoneId: ord.zone_id,
        zoneName: ord.zone_name,
        requesterName: ord.requester_name,
        priority: ord.priority,
        status: ord.status,
        notes: ord.notes ?? '',
        items: [],
        dataSourceLabel: ord.data_source_label,
        createdAt: ord.created_at,
        updatedAt: ord.updated_at,
      };
    }

    const resp = await fetch('/api/relief-orders', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    const data = await parseJsonOrThrow<{ order: ReliefOrder }>(resp);
    return data.order;
  },

  async updateReliefOrder(id: string, payload: Partial<ReliefOrder>, token: string | null, isDemo = false): Promise<ReliefOrder> {
    if (useSupabase(isDemo) && supabase) {
      const { data, error } = await supabase
        .from('relief_orders')
        .update({
          status: payload.status,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select()
        .single();
      if (error || !data) throw new Error(error?.message || 'Failed to update relief order in Supabase.');
      return {
        id: data.id,
        incidentId: data.incident_id,
        zoneId: data.zone_id,
        zoneName: data.zone_name,
        requesterName: data.requester_name,
        priority: data.priority,
        status: data.status,
        notes: data.notes ?? '',
        items: [],
        dataSourceLabel: data.data_source_label,
        createdAt: data.created_at,
        updatedAt: data.updated_at,
      };
    }

    const resp = await fetch(`/api/relief-orders/${id}`, {
      method: 'PUT',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    const data = await parseJsonOrThrow<{ order: ReliefOrder }>(resp);
    return data.order;
  },

  async fetchWeather(latitude: number, longitude: number, isDemo = false): Promise<WeatherReport> {
    if (useSupabase(isDemo) && supabase) {
      const { data, error } = await supabase.functions.invoke('weather', {
        body: { latitude, longitude },
      });
      if (!error && data?.current) {
        return {
          provider: data.provider,
          dataSourceLabel: data.dataSourceLabel,
          retrievedAt: data.retrievedAt,
          temperatureC: Number(data.current.temperature_2m ?? 28),
          precipitationMm: Number(data.current.precipitation ?? 0),
          windSpeedKmh: Number(data.current.wind_speed_10m ?? 12),
          conditionSummary:
            Number(data.current.precipitation ?? 0) > 5
              ? 'Active Rainfall'
              : 'Observed Conditions',
          note: data.note,
        };
      }
    }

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
