-- RESQNET AI — Migration 002: Row Level Security Policies & Transactional RPC Functions

-- Trigger to automatically create profile on user signup with fixed safe default role ('operator')
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role, organization)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(COALESCE(NEW.email, 'Responder'), '@', 1)),
    'operator',
    COALESCE(NEW.raw_user_meta_data->>'organization', 'Emergency Logistics Command')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Helper function: read authenticated user's server-assigned role
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((SELECT role FROM public.profiles WHERE id = auth.uid()), 'viewer');
$$;

-- Enable RLS across all 14 tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affected_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicle_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.relief_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.relief_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.missions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mission_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.route_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mission_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- Profiles: users read/update own profile name/org only; role is immutable from client
CREATE POLICY "profiles_select_authenticated" ON public.profiles
  FOR SELECT TO authenticated USING (id = auth.uid() OR public.current_user_role() IN ('coordinator', 'admin'));

CREATE POLICY "profiles_update_self_safe" ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid() AND role = (SELECT role FROM public.profiles WHERE id = auth.uid()));

-- Demo read-only access on non-PII operational tables (explicitly read-only for anon)
CREATE POLICY "incidents_read_all" ON public.incidents FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "affected_zones_read_all" ON public.affected_zones FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "inventory_read_all" ON public.inventory FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "vehicles_read_all" ON public.vehicles FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "vehicle_locations_read_all" ON public.vehicle_locations FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "relief_orders_read_all" ON public.relief_orders FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "relief_order_items_read_all" ON public.relief_order_items FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "missions_read_all" ON public.missions FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "mission_items_read_all" ON public.mission_items FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "agent_logs_read_all" ON public.agent_logs FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "route_assessments_read_all" ON public.route_assessments FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "mission_approvals_read_authenticated" ON public.mission_approvals FOR SELECT TO authenticated USING (true);
CREATE POLICY "activity_logs_read_authenticated" ON public.activity_logs FOR SELECT TO authenticated USING (true);

-- Authenticated operational write policies (operator, coordinator, admin)
CREATE POLICY "incidents_write_ops" ON public.incidents
  FOR ALL TO authenticated
  USING (public.current_user_role() IN ('operator', 'coordinator', 'admin'))
  WITH CHECK (public.current_user_role() IN ('operator', 'coordinator', 'admin'));

CREATE POLICY "affected_zones_write_ops" ON public.affected_zones
  FOR ALL TO authenticated
  USING (public.current_user_role() IN ('operator', 'coordinator', 'admin'))
  WITH CHECK (public.current_user_role() IN ('operator', 'coordinator', 'admin'));

CREATE POLICY "inventory_write_ops" ON public.inventory
  FOR ALL TO authenticated
  USING (public.current_user_role() IN ('operator', 'coordinator', 'admin'))
  WITH CHECK (public.current_user_role() IN ('operator', 'coordinator', 'admin'));

CREATE POLICY "vehicles_write_ops" ON public.vehicles
  FOR ALL TO authenticated
  USING (public.current_user_role() IN ('operator', 'coordinator', 'admin'))
  WITH CHECK (public.current_user_role() IN ('operator', 'coordinator', 'admin'));

CREATE POLICY "vehicle_locations_write_ops" ON public.vehicle_locations
  FOR ALL TO authenticated
  USING (public.current_user_role() IN ('operator', 'coordinator', 'admin'))
  WITH CHECK (public.current_user_role() IN ('operator', 'coordinator', 'admin'));

CREATE POLICY "relief_orders_write_ops" ON public.relief_orders
  FOR ALL TO authenticated
  USING (public.current_user_role() IN ('operator', 'coordinator', 'admin'))
  WITH CHECK (public.current_user_role() IN ('operator', 'coordinator', 'admin'));

CREATE POLICY "relief_order_items_write_ops" ON public.relief_order_items
  FOR ALL TO authenticated
  USING (public.current_user_role() IN ('operator', 'coordinator', 'admin'))
  WITH CHECK (public.current_user_role() IN ('operator', 'coordinator', 'admin'));

-- Missions: operators can propose, ONLY coordinator/admin can approve via RPC or policy
CREATE POLICY "missions_insert_ops" ON public.missions
  FOR INSERT TO authenticated
  WITH CHECK (public.current_user_role() IN ('operator', 'coordinator', 'admin') AND approval_status = 'PROPOSED');

CREATE POLICY "missions_update_coordinator" ON public.missions
  FOR UPDATE TO authenticated
  USING (public.current_user_role() IN ('coordinator', 'admin'))
  WITH CHECK (public.current_user_role() IN ('coordinator', 'admin'));

CREATE POLICY "mission_items_insert_ops" ON public.mission_items
  FOR INSERT TO authenticated
  WITH CHECK (public.current_user_role() IN ('operator', 'coordinator', 'admin'));

CREATE POLICY "agent_logs_insert_ops" ON public.agent_logs
  FOR INSERT TO authenticated
  WITH CHECK (public.current_user_role() IN ('operator', 'coordinator', 'admin'));

CREATE POLICY "route_assessments_insert_ops" ON public.route_assessments
  FOR INSERT TO authenticated
  WITH CHECK (public.current_user_role() IN ('operator', 'coordinator', 'admin'));

CREATE POLICY "mission_approvals_insert_coordinator" ON public.mission_approvals
  FOR INSERT TO authenticated
  WITH CHECK (public.current_user_role() IN ('coordinator', 'admin') AND reviewer_id = auth.uid());

CREATE POLICY "activity_logs_insert_authenticated" ON public.activity_logs
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

-- Atomic Transaction Function: Approve Proposed Mission
-- Validates role, locks inventory rows, ensures non-negative stock, prevents double vehicle allocation,
-- commits inventory deduction and vehicle assignment ONLY upon human approval.
CREATE OR REPLACE FUNCTION public.approve_mission_tx(
  p_mission_id UUID,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_role TEXT;
  v_mission RECORD;
  v_item RECORD;
  v_avail INTEGER;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to approve missions';
  END IF;

  SELECT role INTO v_role FROM public.profiles WHERE id = v_user_id;
  IF v_role NOT IN ('coordinator', 'admin') THEN
    RAISE EXCEPTION 'Insufficient privileges: coordinator or admin role required';
  END IF;

  SELECT * INTO v_mission FROM public.missions WHERE id = p_mission_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Mission not found';
  END IF;

  IF v_mission.approval_status <> 'PROPOSED' THEN
    RAISE EXCEPTION 'Mission is already in status %', v_mission.approval_status;
  END IF;

  -- Validate and lock recommended vehicle to prevent double allocation
  IF v_mission.recommended_vehicle_id IS NOT NULL THEN
    PERFORM 1 FROM public.vehicles
    WHERE id = v_mission.recommended_vehicle_id
      AND status = 'AVAILABLE'
      AND assigned_mission_id IS NULL
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Recommended vehicle is no longer AVAILABLE or is assigned to another mission';
    END IF;

    UPDATE public.vehicles
    SET status = 'ASSIGNED',
        assigned_mission_id = p_mission_id,
        updated_at = NOW()
    WHERE id = v_mission.recommended_vehicle_id;
  END IF;

  -- Commit stock deductions atomically
  FOR v_item IN SELECT * FROM public.mission_items WHERE mission_id = p_mission_id LOOP
    SELECT available_quantity INTO v_avail
    FROM public.inventory
    WHERE id = v_item.inventory_id
    FOR UPDATE;

    IF v_avail IS NULL OR v_avail < v_item.allocated_quantity THEN
      RAISE EXCEPTION 'Insufficient stock for item % (available: %, requested: %)', v_item.item_name, COALESCE(v_avail, 0), v_item.allocated_quantity;
    END IF;

    UPDATE public.inventory
    SET available_quantity = available_quantity - v_item.allocated_quantity,
        updated_at = NOW()
    WHERE id = v_item.inventory_id;
  END LOOP;

  UPDATE public.missions
  SET approval_status = 'APPROVED',
      updated_at = NOW()
  WHERE id = p_mission_id;

  INSERT INTO public.mission_approvals (mission_id, reviewer_id, decision, notes)
  VALUES (p_mission_id, v_user_id, 'APPROVED', p_notes);

  INSERT INTO public.activity_logs (actor_id, action_type, entity_type, entity_id, description, data_source_label)
  VALUES (v_user_id, 'MISSION_APPROVED', 'mission', p_mission_id, 'Human commander approved proposed mission ' || v_mission.mission_code, 'VERIFIED');

  RETURN jsonb_build_object('status', 'APPROVED', 'mission_id', p_mission_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_mission_tx(
  p_mission_id UUID,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_role TEXT;
  v_mission RECORD;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to reject missions';
  END IF;

  SELECT role INTO v_role FROM public.profiles WHERE id = v_user_id;
  IF v_role NOT IN ('coordinator', 'admin') THEN
    RAISE EXCEPTION 'Insufficient privileges: coordinator or admin role required';
  END IF;

  SELECT * INTO v_mission FROM public.missions WHERE id = p_mission_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Mission not found';
  END IF;

  IF v_mission.approval_status <> 'PROPOSED' THEN
    RAISE EXCEPTION 'Mission is already in status %', v_mission.approval_status;
  END IF;

  UPDATE public.missions
  SET approval_status = 'REJECTED',
      updated_at = NOW()
  WHERE id = p_mission_id;

  INSERT INTO public.mission_approvals (mission_id, reviewer_id, decision, notes)
  VALUES (p_mission_id, v_user_id, 'REJECTED', p_notes);

  INSERT INTO public.activity_logs (actor_id, action_type, entity_type, entity_id, description, data_source_label)
  VALUES (v_user_id, 'MISSION_REJECTED', 'mission', p_mission_id, 'Human commander rejected proposed mission ' || v_mission.mission_code, 'VERIFIED');

  RETURN jsonb_build_object('status', 'REJECTED', 'mission_id', p_mission_id);
END;
$$;
