-- RESQNET AI — Migration 001: Core PostgreSQL Schema
-- All 14 required operational tables with strict constraints, foreign keys, and indexes.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. profiles (linked to auth.users; role cannot be self-escalated by clients)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL DEFAULT 'Responder',
  role TEXT NOT NULL DEFAULT 'operator' CHECK (role IN ('viewer', 'operator', 'coordinator', 'admin')),
  organization TEXT DEFAULT 'Emergency Logistics Command',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. incidents
CREATE TABLE IF NOT EXISTS public.incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  disaster_type TEXT NOT NULL CHECK (disaster_type IN ('Flood', 'Cyclone', 'Earthquake', 'Landslide', 'Heatwave', 'Wildfire', 'Industrial')),
  location_name TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  severity INTEGER NOT NULL CHECK (severity BETWEEN 1 AND 10),
  affected_population INTEGER NOT NULL CHECK (affected_population >= 0),
  description TEXT NOT NULL,
  weather_summary TEXT DEFAULT 'Unverified local weather',
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'MONITORING', 'CONTAINED', 'RESOLVED')),
  data_source_label TEXT NOT NULL DEFAULT 'SIMULATED DATA' CHECK (data_source_label IN ('LIVE DATA', 'SIMULATED DATA', 'AI GENERATED', 'VERIFIED', 'UNVERIFIED')),
  verification_status TEXT NOT NULL DEFAULT 'UNVERIFIED' CHECK (verification_status IN ('VERIFIED', 'UNVERIFIED')),
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. affected_zones
CREATE TABLE IF NOT EXISTS public.affected_zones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES public.incidents(id) ON DELETE CASCADE,
  zone_name TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  estimated_population INTEGER NOT NULL CHECK (estimated_population >= 0),
  damage_level TEXT NOT NULL CHECK (damage_level IN ('SEVERE', 'HIGH', 'MODERATE', 'LOW')),
  access_status TEXT NOT NULL DEFAULT 'UNVERIFIED ROAD CONDITION' CHECK (access_status IN ('OPEN', 'REPORTED DISRUPTION', 'UNVERIFIED ROAD CONDITION')),
  data_source_label TEXT NOT NULL DEFAULT 'SIMULATED DATA',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. inventory
CREATE TABLE IF NOT EXISTS public.inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku TEXT UNIQUE NOT NULL,
  item_name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('Drinking Water', 'Food Packets', 'Medical Kits', 'First-Aid Supplies', 'Blankets', 'Hygiene Kits')),
  warehouse_name TEXT NOT NULL,
  warehouse_lat DOUBLE PRECISION NOT NULL,
  warehouse_lng DOUBLE PRECISION NOT NULL,
  available_quantity INTEGER NOT NULL CHECK (available_quantity >= 0),
  reserved_quantity INTEGER NOT NULL DEFAULT 0 CHECK (reserved_quantity >= 0),
  minimum_threshold INTEGER NOT NULL DEFAULT 100 CHECK (minimum_threshold >= 0),
  unit TEXT NOT NULL DEFAULT 'units',
  data_source_label TEXT NOT NULL DEFAULT 'SIMULATED DATA',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. vehicles
CREATE TABLE IF NOT EXISTS public.vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  callsign TEXT UNIQUE NOT NULL,
  vehicle_type TEXT NOT NULL CHECK (vehicle_type IN ('Heavy Relief Truck', '4x4 Utility Van', 'Medical Ambulance', 'Water Tanker', 'Rescue Boat', 'Cargo Helicopter')),
  capacity_units INTEGER NOT NULL CHECK (capacity_units > 0),
  status TEXT NOT NULL DEFAULT 'AVAILABLE' CHECK (status IN ('AVAILABLE', 'ASSIGNED', 'IN_TRANSIT', 'MAINTENANCE')),
  fuel_percent INTEGER CHECK (fuel_percent BETWEEN 0 AND 100),
  base_location TEXT NOT NULL,
  assigned_mission_id UUID,
  data_source_label TEXT NOT NULL DEFAULT 'SIMULATED DATA',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. vehicle_locations
CREATE TABLE IF NOT EXISTS public.vehicle_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id UUID NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE,
  latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  location_label TEXT NOT NULL,
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. relief_orders
CREATE TABLE IF NOT EXISTS public.relief_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES public.incidents(id) ON DELETE CASCADE,
  zone_id UUID REFERENCES public.affected_zones(id) ON DELETE SET NULL,
  zone_name TEXT NOT NULL,
  requester_name TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'HIGH' CHECK (priority IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW')),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'UNDER REVIEW', 'APPROVED', 'PREPARING', 'FULFILLED', 'REJECTED')),
  notes TEXT,
  data_source_label TEXT NOT NULL DEFAULT 'SIMULATED DATA',
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. relief_order_items
CREATE TABLE IF NOT EXISTS public.relief_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.relief_orders(id) ON DELETE CASCADE,
  inventory_id UUID REFERENCES public.inventory(id) ON DELETE SET NULL,
  item_name TEXT NOT NULL,
  category TEXT NOT NULL,
  requested_quantity INTEGER NOT NULL CHECK (requested_quantity > 0),
  allocated_quantity INTEGER NOT NULL DEFAULT 0 CHECK (allocated_quantity >= 0),
  unit TEXT NOT NULL DEFAULT 'units'
);

-- 9. missions
CREATE TABLE IF NOT EXISTS public.missions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mission_code TEXT UNIQUE NOT NULL,
  incident_id UUID NOT NULL REFERENCES public.incidents(id) ON DELETE CASCADE,
  destination_name TEXT NOT NULL,
  destination_lat DOUBLE PRECISION NOT NULL,
  destination_lng DOUBLE PRECISION NOT NULL,
  recommended_vehicle_id UUID REFERENCES public.vehicles(id) ON DELETE SET NULL,
  priority TEXT NOT NULL DEFAULT 'HIGH' CHECK (priority IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW')),
  approval_status TEXT NOT NULL DEFAULT 'PROPOSED' CHECK (approval_status IN ('PROPOSED', 'APPROVED', 'REJECTED', 'COMPLETED')),
  estimated_duration_mins INTEGER CHECK (estimated_duration_mins >= 0),
  distance_km NUMERIC(8,2) CHECK (distance_km >= 0),
  ai_summary TEXT NOT NULL,
  execution_mode TEXT NOT NULL DEFAULT 'RULE-BASED FALLBACK' CHECK (execution_mode IN ('GEMINI_API', 'RULE-BASED FALLBACK')),
  data_source_label TEXT NOT NULL DEFAULT 'AI GENERATED',
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.vehicles
  DROP CONSTRAINT IF EXISTS fk_vehicles_assigned_mission,
  ADD CONSTRAINT fk_vehicles_assigned_mission
  FOREIGN KEY (assigned_mission_id) REFERENCES public.missions(id) ON DELETE SET NULL;

-- 10. mission_items
CREATE TABLE IF NOT EXISTS public.mission_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mission_id UUID NOT NULL REFERENCES public.missions(id) ON DELETE CASCADE,
  inventory_id UUID NOT NULL REFERENCES public.inventory(id) ON DELETE RESTRICT,
  item_name TEXT NOT NULL,
  required_quantity INTEGER NOT NULL CHECK (required_quantity > 0),
  allocated_quantity INTEGER NOT NULL CHECK (allocated_quantity >= 0),
  shortage_quantity INTEGER NOT NULL DEFAULT 0 CHECK (shortage_quantity >= 0)
);

-- 11. agent_logs
CREATE TABLE IF NOT EXISTS public.agent_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mission_id UUID REFERENCES public.missions(id) ON DELETE SET NULL,
  incident_id UUID REFERENCES public.incidents(id) ON DELETE SET NULL,
  agent_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('IDLE', 'RUNNING', 'COMPLETED', 'FALLBACK', 'ERROR')),
  execution_mode TEXT NOT NULL DEFAULT 'RULE-BASED FALLBACK',
  duration_ms INTEGER NOT NULL DEFAULT 0 CHECK (duration_ms >= 0),
  input_summary TEXT NOT NULL,
  output_summary TEXT NOT NULL,
  structured_output JSONB NOT NULL DEFAULT '{}'::jsonb,
  error_message TEXT,
  data_source_label TEXT NOT NULL DEFAULT 'AI GENERATED',
  executed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. route_assessments
CREATE TABLE IF NOT EXISTS public.route_assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mission_id UUID REFERENCES public.missions(id) ON DELETE CASCADE,
  incident_id UUID NOT NULL REFERENCES public.incidents(id) ON DELETE CASCADE,
  origin_name TEXT NOT NULL,
  origin_lat DOUBLE PRECISION NOT NULL,
  origin_lng DOUBLE PRECISION NOT NULL,
  destination_name TEXT NOT NULL,
  destination_lat DOUBLE PRECISION NOT NULL,
  destination_lng DOUBLE PRECISION NOT NULL,
  distance_km NUMERIC(8,2) NOT NULL CHECK (distance_km >= 0),
  estimated_duration_mins INTEGER,
  route_label TEXT NOT NULL DEFAULT 'CANDIDATE ROUTE' CHECK (route_label IN ('CANDIDATE ROUTE', 'REPORTED DISRUPTION', 'UNVERIFIED ROAD CONDITION')),
  weather_notes TEXT,
  disruption_notes TEXT,
  waypoints JSONB NOT NULL DEFAULT '[]'::jsonb,
  data_source_label TEXT NOT NULL DEFAULT 'AI GENERATED',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. mission_approvals
CREATE TABLE IF NOT EXISTS public.mission_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mission_id UUID NOT NULL REFERENCES public.missions(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  decision TEXT NOT NULL CHECK (decision IN ('APPROVED', 'REJECTED')),
  notes TEXT,
  decided_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. activity_logs
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_email TEXT,
  action_type TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  description TEXT NOT NULL,
  data_source_label TEXT NOT NULL DEFAULT 'SIMULATED DATA',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for query performance
CREATE INDEX IF NOT EXISTS idx_incidents_status ON public.incidents(status);
CREATE INDEX IF NOT EXISTS idx_affected_zones_incident ON public.affected_zones(incident_id);
CREATE INDEX IF NOT EXISTS idx_inventory_category ON public.inventory(category);
CREATE INDEX IF NOT EXISTS idx_vehicles_status ON public.vehicles(status);
CREATE INDEX IF NOT EXISTS idx_vehicle_locations_vehicle ON public.vehicle_locations(vehicle_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_relief_orders_incident ON public.relief_orders(incident_id, status);
CREATE INDEX IF NOT EXISTS idx_missions_approval ON public.missions(approval_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_logs_executed ON public.agent_logs(executed_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON public.activity_logs(created_at DESC);
