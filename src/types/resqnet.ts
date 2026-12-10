export type DataSourceLabel =
  | 'LIVE DATA'
  | 'SIMULATED DATA'
  | 'AI GENERATED'
  | 'VERIFIED'
  | 'UNVERIFIED';

export type DisasterType =
  | 'Flood'
  | 'Cyclone'
  | 'Earthquake'
  | 'Landslide'
  | 'Heatwave'
  | 'Wildfire'
  | 'Industrial';

export type IncidentStatus = 'ACTIVE' | 'MONITORING' | 'CONTAINED' | 'RESOLVED';

export type SupplyCategory =
  | 'Drinking Water'
  | 'Food Packets'
  | 'Medical Kits'
  | 'First-Aid Supplies'
  | 'Blankets'
  | 'Hygiene Kits';

export type VehicleType =
  | 'Heavy Relief Truck'
  | '4x4 Utility Van'
  | 'Medical Ambulance'
  | 'Water Tanker'
  | 'Rescue Boat'
  | 'Cargo Helicopter';

export type VehicleStatus = 'AVAILABLE' | 'ASSIGNED' | 'IN_TRANSIT' | 'MAINTENANCE';

export type PriorityLevel = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export type ReliefOrderStatus =
  | 'PENDING'
  | 'UNDER REVIEW'
  | 'APPROVED'
  | 'PREPARING'
  | 'FULFILLED'
  | 'REJECTED';

export type MissionApprovalStatus = 'PROPOSED' | 'APPROVED' | 'REJECTED' | 'COMPLETED';

export type RouteLabel =
  | 'CANDIDATE ROUTE'
  | 'REPORTED DISRUPTION'
  | 'UNVERIFIED ROAD CONDITION';

export type AgentExecutionStatus = 'IDLE' | 'RUNNING' | 'COMPLETED' | 'FALLBACK' | 'ERROR';

export type ExecutionMode = 'GEMINI_API' | 'RULE-BASED FALLBACK';

export type UserRole = 'viewer' | 'operator' | 'coordinator' | 'admin';

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  organization: string;
  isDemo?: boolean;
}

export interface Incident {
  id: string;
  title: string;
  disasterType: DisasterType;
  locationName: string;
  latitude: number;
  longitude: number;
  severity: number; // 1-10
  affectedPopulation: number;
  description: string;
  weatherSummary: string;
  status: IncidentStatus;
  dataSourceLabel: DataSourceLabel;
  verificationStatus: 'VERIFIED' | 'UNVERIFIED';
  createdAt: string;
  updatedAt: string;
}

export interface AffectedZone {
  id: string;
  incidentId: string;
  zoneName: string;
  latitude: number;
  longitude: number;
  estimatedPopulation: number;
  damageLevel: 'SEVERE' | 'HIGH' | 'MODERATE' | 'LOW';
  accessStatus: 'OPEN' | 'REPORTED DISRUPTION' | 'UNVERIFIED ROAD CONDITION';
  dataSourceLabel: DataSourceLabel;
}

export interface InventoryItem {
  id: string;
  sku: string;
  itemName: string;
  category: SupplyCategory;
  warehouseName: string;
  warehouseLat: number;
  warehouseLng: number;
  availableQuantity: number;
  reservedQuantity: number;
  minimumThreshold: number;
  unit: string;
  dataSourceLabel: DataSourceLabel;
  updatedAt: string;
}

export interface Vehicle {
  id: string;
  callsign: string;
  vehicleType: VehicleType;
  capacityUnits: number;
  status: VehicleStatus;
  fuelPercent: number | null;
  baseLocation: string;
  assignedMissionId: string | null;
  latitude: number;
  longitude: number;
  locationLabel: string;
  isSimulatedLocation: boolean;
  dataSourceLabel: DataSourceLabel;
  updatedAt: string;
}

export interface ReliefOrderItem {
  id: string;
  inventoryId: string | null;
  itemName: string;
  category: SupplyCategory;
  requestedQuantity: number;
  allocatedQuantity: number;
  unit: string;
}

export interface ReliefOrder {
  id: string;
  incidentId: string;
  zoneId: string | null;
  zoneName: string;
  requesterName: string;
  priority: PriorityLevel;
  status: ReliefOrderStatus;
  notes: string;
  items: ReliefOrderItem[];
  dataSourceLabel: DataSourceLabel;
  createdAt: string;
  updatedAt: string;
}

export interface MissionItem {
  id: string;
  inventoryId: string;
  itemName: string;
  category: SupplyCategory;
  requiredQuantity: number;
  allocatedQuantity: number;
  shortageQuantity: number;
  unit: string;
}

export interface RouteAssessment {
  id: string;
  missionId: string | null;
  incidentId: string;
  originName: string;
  originLat: number;
  originLng: number;
  destinationName: string;
  destinationLat: number;
  destinationLng: number;
  distanceKm: number;
  estimatedDurationMins: number | null;
  routeLabel: RouteLabel;
  weatherNotes: string;
  disruptionNotes: string;
  waypoints: [number, number][];
  dataSourceLabel: DataSourceLabel;
  createdAt: string;
}

export interface Mission {
  id: string;
  missionCode: string;
  incidentId: string;
  incidentTitle: string;
  destinationName: string;
  destinationLat: number;
  destinationLng: number;
  recommendedVehicleId: string | null;
  recommendedVehicleCallsign: string | null;
  recommendedVehicleType: VehicleType | null;
  priority: PriorityLevel;
  approvalStatus: MissionApprovalStatus;
  estimatedDurationMins: number | null;
  distanceKm: number | null;
  items: MissionItem[];
  routeAssessment: RouteAssessment | null;
  aiSummary: string;
  executionMode: ExecutionMode;
  dataSourceLabel: DataSourceLabel;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  reviewNotes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AgentLogEntry {
  id: string;
  missionId: string | null;
  incidentId: string | null;
  agentKey: 'disaster' | 'supply' | 'fleet' | 'route' | 'relief' | 'coordinator';
  agentName: string;
  responsibility: string;
  status: AgentExecutionStatus;
  executionMode: ExecutionMode;
  durationMs: number;
  inputSummary: string;
  outputSummary: string;
  structuredOutput: Record<string, unknown>;
  errorMessage: string | null;
  dataSourceLabel: DataSourceLabel;
  executedAt: string;
}

export interface ActivityLogEntry {
  id: string;
  actorEmail: string;
  actionType: string;
  entityType: string;
  entityId: string | null;
  description: string;
  dataSourceLabel: DataSourceLabel;
  createdAt: string;
}

export interface WeatherReport {
  provider: string;
  dataSourceLabel: DataSourceLabel;
  retrievedAt: string;
  temperatureC: number;
  precipitationMm: number;
  windSpeedKmh: number;
  conditionSummary: string;
  note?: string;
}

export interface AppStatePayload {
  mode: 'DEMO' | 'CONNECTED';
  incidents: Incident[];
  affectedZones: AffectedZone[];
  inventory: InventoryItem[];
  vehicles: Vehicle[];
  reliefOrders: ReliefOrder[];
  missions: Mission[];
  routeAssessments: RouteAssessment[];
  agentLogs: AgentLogEntry[];
  activityLogs: ActivityLogEntry[];
}
