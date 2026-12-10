import type {
  AgentLogEntry,
  Incident,
  InventoryItem,
  PriorityLevel,
  ReliefOrder,
} from '../types/resqnet';

export interface SupplyAgentInput {
  incident: Incident;
  inventory: InventoryItem[];
  reliefOrders: ReliefOrder[];
}

export interface SupplyDemandLine {
  inventoryId: string;
  itemName: string;
  category: InventoryItem['category'];
  availableQuantity: number;
  requiredQuantity: number;
  allocatableQuantity: number;
  shortageQuantity: number;
  unit: string;
  lowStockAlert: boolean;
}

export interface SupplyAgentOutput {
  lines: SupplyDemandLine[];
  totalRequired: number;
  totalAllocatable: number;
  totalShortage: number;
  criticalShortages: string[];
  priority: PriorityLevel;
  recommendations: string[];
}

export function runSupplyInventoryRuleBased(
  input: SupplyAgentInput
): { output: SupplyAgentOutput; log: Omit<AgentLogEntry, 'id' | 'missionId'> } {
  const started = performance.now();
  const { incident, inventory, reliefOrders } = input;

  const activeOrders = reliefOrders.filter(
    (o) => o.incidentId === incident.id && o.status !== 'REJECTED' && o.status !== 'FULFILLED'
  );

  // Sum explicit order demand by inventoryId or category
  const demandByInvId = new Map<string, number>();
  const demandByCategory = new Map<string, number>();

  for (const order of activeOrders) {
    for (const item of order.items) {
      const remaining = Math.max(0, item.requestedQuantity - item.allocatedQuantity);
      if (item.inventoryId) {
        demandByInvId.set(
          item.inventoryId,
          (demandByInvId.get(item.inventoryId) ?? 0) + remaining
        );
      } else {
        demandByCategory.set(
          item.category,
          (demandByCategory.get(item.category) ?? 0) + remaining
        );
      }
    }
  }

  // Baseline per-capita calculation when orders don't specify an item yet
  const baselineFactor = Math.max(25, Math.round(incident.affectedPopulation * 0.015));

  const lines: SupplyDemandLine[] = inventory.map((inv) => {
    const orderNeed =
      (demandByInvId.get(inv.id) ?? 0) + (demandByCategory.get(inv.category) ?? 0);
    const requiredQuantity = orderNeed > 0 ? orderNeed : Math.min(baselineFactor, 600);
    // Strict constraint: never allocate more stock than is available
    const allocatableQuantity = Math.min(inv.availableQuantity, requiredQuantity);
    const shortageQuantity = Math.max(0, requiredQuantity - inv.availableQuantity);
    const lowStockAlert =
      inv.availableQuantity <= inv.minimumThreshold || shortageQuantity > 0;

    return {
      inventoryId: inv.id,
      itemName: inv.itemName,
      category: inv.category,
      availableQuantity: inv.availableQuantity,
      requiredQuantity,
      allocatableQuantity,
      shortageQuantity,
      unit: inv.unit,
      lowStockAlert,
    };
  });

  const totalRequired = lines.reduce((acc, l) => acc + l.requiredQuantity, 0);
  const totalAllocatable = lines.reduce((acc, l) => acc + l.allocatableQuantity, 0);
  const totalShortage = lines.reduce((acc, l) => acc + l.shortageQuantity, 0);
  const criticalShortages = lines
    .filter((l) => l.shortageQuantity > 0 || l.availableQuantity <= 150)
    .map((l) => `${l.itemName} (shortage: ${l.shortageQuantity} ${l.unit})`);

  const priority: PriorityLevel =
    totalShortage > 200 ? 'CRITICAL' : totalShortage > 0 ? 'HIGH' : 'MEDIUM';

  const recommendations = [
    totalShortage > 0
      ? `Procurement alert: ${totalShortage} total units short across ${criticalShortages.length} item lines.`
      : 'Current depot stock covers immediate proposed allocation without deficit.',
    'All allocations are capped at verified warehouse available_quantity and held until human approval.',
  ];

  const output: SupplyAgentOutput = {
    lines,
    totalRequired,
    totalAllocatable,
    totalShortage,
    criticalShortages,
    priority,
    recommendations,
  };

  return {
    output,
    log: {
      incidentId: incident.id,
      agentKey: 'supply',
      agentName: 'Supply & Inventory Agent',
      responsibility:
        'Audits warehouse stock, calculates Shortage = max(0, Required - Available), and caps allocations.',
      status: 'FALLBACK',
      executionMode: 'RULE-BASED FALLBACK',
      durationMs: Math.max(1, Math.round(performance.now() - started)),
      inputSummary: `${inventory.length} SKU lines evaluated against ${activeOrders.length} active relief orders`,
      outputSummary: `Required: ${totalRequired}, Allocatable: ${totalAllocatable}, Shortage: ${totalShortage} units`,
      structuredOutput: output as unknown as Record<string, unknown>,
      errorMessage: null,
      dataSourceLabel: 'AI GENERATED',
      executedAt: new Date().toISOString(),
    },
  };
}
