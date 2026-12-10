-- RESQNET AI — Migration 003: Simulated Seed Data
-- All seed records are explicitly labeled as SIMULATED DATA for hackathon demonstration.

-- Incidents (3 simulated disasters in Andhra Pradesh / coastal & Rayalaseema corridor)
INSERT INTO public.incidents (id, title, disaster_type, location_name, latitude, longitude, severity, affected_population, description, weather_summary, status, data_source_label, verification_status)
VALUES
  ('11111111-1111-4111-8111-111111111101', 'Penna River Basin Flash Flooding', 'Flood', 'Rajampet & Kadapa Corridor, AP', 14.1950, 79.1580, 9, 18400, 'Heavy upstream catchment rainfall caused riverbank overflow across low-lying agricultural wards and disrupted two arterial culverts.', 'Heavy rain squalls, 42 km/h gusts (Simulated)', 'ACTIVE', 'SIMULATED DATA', 'UNVERIFIED'),
  ('11111111-1111-4111-8111-111111111102', 'Coastal Cyclone Surge & Feeder Disruption', 'Cyclone', 'Nellore Coastal Belt, AP', 14.4426, 79.9865, 8, 24500, 'Storm surge warning along coastal fishing hamlets requiring immediate potable water, shelter blankets, and backup medical supplies.', 'Gale winds 78 km/h, coastal storm surge (Simulated)', 'ACTIVE', 'SIMULATED DATA', 'UNVERIFIED'),
  ('11111111-1111-4111-8111-111111111103', 'Eastern Ghats Slope Slip & Road Blockage', 'Landslide', 'Tirupati Ghat Approach, AP', 13.6833, 79.3500, 6, 4200, 'Saturated hillside triggered debris flow along secondary approach road; uphill clinics need trauma kits and hygiene replenishment.', 'Overcast, intermittent drizzle (Simulated)', 'MONITORING', 'SIMULATED DATA', 'UNVERIFIED')
ON CONFLICT (id) DO NOTHING;

-- Affected Zones
INSERT INTO public.affected_zones (id, incident_id, zone_name, latitude, longitude, estimated_population, damage_level, access_status, data_source_label)
VALUES
  ('22222222-2222-4222-8222-222222222201', '11111111-1111-4111-8111-111111111101', 'Rajampet Ward 4 Relief Camp', 14.1890, 79.1620, 6200, 'SEVERE', 'REPORTED DISRUPTION', 'SIMULATED DATA'),
  ('22222222-2222-4222-8222-222222222202', '11111111-1111-4111-8111-111111111101', 'Nandalur Lowland Cluster', 14.2660, 79.1140, 4800, 'HIGH', 'UNVERIFIED ROAD CONDITION', 'SIMULATED DATA'),
  ('22222222-2222-4222-8222-222222222203', '11111111-1111-4111-8111-111111111102', 'Krishnapatnam Coastal Shelter', 14.2870, 80.1210, 9400, 'SEVERE', 'REPORTED DISRUPTION', 'SIMULATED DATA'),
  ('22222222-2222-4222-8222-222222222204', '11111111-1111-4111-8111-111111111103', 'Chandragiri Ridge Outpost', 13.5880, 79.3180, 2100, 'MODERATE', 'OPEN', 'SIMULATED DATA')
ON CONFLICT (id) DO NOTHING;

-- Supply Inventory (6 essential categories)
INSERT INTO public.inventory (id, sku, item_name, category, warehouse_name, warehouse_lat, warehouse_lng, available_quantity, reserved_quantity, minimum_threshold, unit, data_source_label)
VALUES
  ('33333333-3333-4333-8333-333333333301', 'WAT-20L-01', 'Potable Drinking Water (20L Jerrycans)', 'Drinking Water', 'Tirupati Central Logistics Hub', 13.6288, 79.4192, 1850, 0, 600, 'cans', 'SIMULATED DATA'),
  ('33333333-3333-4333-8333-333333333302', 'FOD-MRE-02', 'Ready-to-Eat Emergency Food Packets', 'Food Packets', 'Tirupati Central Logistics Hub', 13.6288, 79.4192, 3200, 0, 1000, 'packs', 'SIMULATED DATA'),
  ('33333333-3333-4333-8333-333333333303', 'MED-TRM-03', 'Trauma & Essential Medical Kits', 'Medical Kits', 'Kadapa Regional Medical Depot', 14.4673, 78.8242, 145, 0, 200, 'kits', 'SIMULATED DATA'),
  ('33333333-3333-4333-8333-333333333304', 'FAD-BAS-04', 'Field First-Aid Supplies', 'First-Aid Supplies', 'Kadapa Regional Medical Depot', 14.4673, 78.8242, 540, 0, 250, 'kits', 'SIMULATED DATA'),
  ('33333333-3333-4333-8333-333333333305', 'BLK-THM-05', 'Thermal Emergency Blankets', 'Blankets', 'Nellore Coastal Staging Depot', 14.4490, 79.9720, 410, 0, 500, 'units', 'SIMULATED DATA'),
  ('33333333-3333-4333-8333-333333333306', 'HYG-SAN-06', 'Sanitation & Hygiene Kits', 'Hygiene Kits', 'Tirupati Central Logistics Hub', 13.6288, 79.4192, 890, 0, 300, 'kits', 'SIMULATED DATA')
ON CONFLICT (id) DO NOTHING;

-- Vehicles (6 simulated response assets)
INSERT INTO public.vehicles (id, callsign, vehicle_type, capacity_units, status, fuel_percent, base_location, data_source_label)
VALUES
  ('44444444-4444-4444-8444-444444444401', 'RQ-TRK-01', 'Heavy Relief Truck', 1800, 'AVAILABLE', 92, 'Tirupati Central Logistics Hub', 'SIMULATED DATA'),
  ('44444444-4444-4444-8444-444444444402', 'RQ-TNK-02', 'Water Tanker', 1400, 'AVAILABLE', 88, 'Tirupati Central Logistics Hub', 'SIMULATED DATA'),
  ('44444444-4444-4444-8444-444444444403', 'RQ-AMB-03', 'Medical Ambulance', 320, 'AVAILABLE', 96, 'Kadapa Regional Medical Depot', 'SIMULATED DATA'),
  ('44444444-4444-4444-8444-444444444404', 'RQ-VAN-04', '4x4 Utility Van', 650, 'AVAILABLE', 81, 'Nellore Coastal Staging Depot', 'SIMULATED DATA'),
  ('44444444-4444-4444-8444-444444444405', 'RQ-BOT-05', 'Rescue Boat', 450, 'IN_TRANSIT', 74, 'Nellore Coastal Staging Depot', 'SIMULATED DATA'),
  ('44444444-4444-4444-8444-444444444406', 'RQ-TRK-06', 'Heavy Relief Truck', 1800, 'MAINTENANCE', 45, 'Kadapa Regional Medical Depot', 'SIMULATED DATA')
ON CONFLICT (id) DO NOTHING;

-- Simulated Vehicle Locations
INSERT INTO public.vehicle_locations (vehicle_id, latitude, longitude, location_label, is_simulated)
VALUES
  ('44444444-4444-4444-8444-444444444401', 13.6288, 79.4192, 'Tirupati Central Logistics Hub', TRUE),
  ('44444444-4444-4444-8444-444444444402', 13.6350, 79.4250, 'Tirupati North Staging Yard', TRUE),
  ('44444444-4444-4444-8444-444444444403', 14.4673, 78.8242, 'Kadapa Regional Medical Depot', TRUE),
  ('44444444-4444-4444-8444-444444444404', 14.4490, 79.9720, 'Nellore Coastal Staging Depot', TRUE),
  ('44444444-4444-4444-8444-444444444405', 14.3350, 80.0850, 'Krishnapatnam Coastal Channel (Simulated)', TRUE),
  ('44444444-4444-4444-8444-444444444406', 14.4600, 78.8310, 'Kadapa Maintenance Bay', TRUE);

-- Relief Orders (5 simulated relief requests)
INSERT INTO public.relief_orders (id, incident_id, zone_id, zone_name, requester_name, priority, status, notes, data_source_label)
VALUES
  ('55555555-5555-4555-8555-555555555501', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222201', 'Rajampet Ward 4 Relief Camp', 'District Nodal Officer (Simulated)', 'CRITICAL', 'PENDING', 'Immediate drinking water and medical kit replenishment needed for 6,200 evacuees.', 'SIMULATED DATA'),
  ('55555555-5555-4555-8555-555555555502', '11111111-1111-4111-8111-111111111102', '22222222-2222-4222-8222-222222222203', 'Krishnapatnam Coastal Shelter', 'Coastal Shelter Coordinator (Simulated)', 'CRITICAL', 'PENDING', 'Storm shelter requires blankets, food packets, and sanitation kits.', 'SIMULATED DATA'),
  ('55555555-5555-4555-8555-555555555503', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222202', 'Nandalur Lowland Cluster', 'Block Relief Lead (Simulated)', 'HIGH', 'UNDER REVIEW', 'Food rations and first-aid kits requested before evening high-water mark.', 'SIMULATED DATA'),
  ('55555555-5555-4555-8555-555555555504', '11111111-1111-4111-8111-111111111103', '22222222-2222-4222-8222-222222222204', 'Chandragiri Ridge Outpost', 'Clinic Supervisor (Simulated)', 'MEDIUM', 'APPROVED', 'Trauma kits and hygiene supplies staged for ridge clinic.', 'SIMULATED DATA'),
  ('55555555-5555-4555-8555-555555555505', '11111111-1111-4111-8111-111111111102', '22222222-2222-4222-8222-222222222203', 'Krishnapatnam Coastal Shelter', 'Health Outreach Unit (Simulated)', 'HIGH', 'PENDING', 'Secondary potable water reserve requested for 48-hour buffer.', 'SIMULATED DATA')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.relief_order_items (order_id, inventory_id, item_name, category, requested_quantity, allocated_quantity, unit)
VALUES
  ('55555555-5555-4555-8555-555555555501', '33333333-3333-4333-8333-333333333301', 'Potable Drinking Water (20L Jerrycans)', 'Drinking Water', 500, 0, 'cans'),
  ('55555555-5555-4555-8555-555555555501', '33333333-3333-4333-8333-333333333303', 'Trauma & Essential Medical Kits', 'Medical Kits', 90, 0, 'kits'),
  ('55555555-5555-4555-8555-555555555502', '33333333-3333-4333-8333-333333333305', 'Thermal Emergency Blankets', 'Blankets', 600, 0, 'units'),
  ('55555555-5555-4555-8555-555555555502', '33333333-3333-4333-8333-333333333302', 'Ready-to-Eat Emergency Food Packets', 'Food Packets', 900, 0, 'packs'),
  ('55555555-5555-4555-8555-555555555503', '33333333-3333-4333-8333-333333333304', 'Field First-Aid Supplies', 'First-Aid Supplies', 150, 0, 'kits'),
  ('55555555-5555-4555-8555-555555555504', '33333333-3333-4333-8333-333333333306', 'Sanitation & Hygiene Kits', 'Hygiene Kits', 120, 120, 'kits'),
  ('55555555-5555-4555-8555-555555555505', '33333333-3333-4333-8333-333333333301', 'Potable Drinking Water (20L Jerrycans)', 'Drinking Water', 350, 0, 'cans');
