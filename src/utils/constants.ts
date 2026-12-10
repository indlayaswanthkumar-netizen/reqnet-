import type {
  DisasterType,
  IncidentStatus,
  PriorityLevel,
  ReliefOrderStatus,
  SupplyCategory,
  VehicleStatus,
  VehicleType,
} from '../types/resqnet';

export const DISASTER_TYPES: DisasterType[] = [
  'Flood',
  'Cyclone',
  'Earthquake',
  'Landslide',
  'Heatwave',
  'Wildfire',
  'Industrial',
];

export const INCIDENT_STATUSES: IncidentStatus[] = [
  'ACTIVE',
  'MONITORING',
  'CONTAINED',
  'RESOLVED',
];

export const SUPPLY_CATEGORIES: SupplyCategory[] = [
  'Drinking Water',
  'Food Packets',
  'Medical Kits',
  'First-Aid Supplies',
  'Blankets',
  'Hygiene Kits',
];

export const VEHICLE_TYPES: VehicleType[] = [
  'Heavy Relief Truck',
  '4x4 Utility Van',
  'Medical Ambulance',
  'Water Tanker',
  'Rescue Boat',
  'Cargo Helicopter',
];

export const VEHICLE_STATUSES: VehicleStatus[] = [
  'AVAILABLE',
  'ASSIGNED',
  'IN_TRANSIT',
  'MAINTENANCE',
];

export const PRIORITY_LEVELS: PriorityLevel[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

export const RELIEF_ORDER_STATUSES: ReliefOrderStatus[] = [
  'PENDING',
  'UNDER REVIEW',
  'APPROVED',
  'PREPARING',
  'FULFILLED',
  'REJECTED',
];

export const AGENT_DEFINITIONS = [
  {
    key: 'disaster' as const,
    name: 'Disaster Intelligence Agent',
    responsibility:
      'Classifies disaster type, evaluates incident descriptions, estimates severity (1–10), and prioritizes affected zones.',
  },
  {
    key: 'supply' as const,
    name: 'Supply & Inventory Agent',
    responsibility:
      'Audits available stock across 6 relief categories, computes demand vs. stock shortages, and prevents over-allocation.',
  },
  {
    key: 'fleet' as const,
    name: 'Fleet Coordination Agent',
    responsibility:
      'Identifies AVAILABLE vehicles, matches payload capacity, tracks simulated coordinates, and prevents double allocation.',
  },
  {
    key: 'route' as const,
    name: 'Route Intelligence Agent',
    responsibility:
      'Compares hub-to-zone distances, checks weather disruptions, and proposes candidate routes with explicit safety caveats.',
  },
  {
    key: 'relief' as const,
    name: 'Relief Order Agent',
    responsibility:
      'Validates relief requests, prioritizes urgent camps, and matches request lines against non-negative stock.',
  },
  {
    key: 'coordinator' as const,
    name: 'Central Mission Coordinator',
    responsibility:
      'Orchestrates all five specialist agents, aggregates shortages, logs execution traces, and submits missions for human approval.',
  },
];

export const WAREHOUSE_HUBS = [
  { name: 'Tirupati Central Logistics Hub', latitude: 13.6288, longitude: 79.4192 },
  { name: 'Kadapa Regional Medical Depot', latitude: 14.4673, longitude: 78.8242 },
  { name: 'Nellore Coastal Staging Depot', latitude: 14.449, longitude: 79.972 },
];
