import type {
  AgentLogEntry,
  Incident,
  InventoryItem,
  PriorityLevel,
  ReliefOrder,
} from '../types/resqnet';

export interface ReliefAgentInput {
  incident: Incident;
  reliefOrders: ReliefOrder[];
  inventory: InventoryItem[];
}

export interface ReliefAgentOutput {
  prioritizedOrders: Array<{
    orderId: string;
    zoneName: string;
    priority: PriorityLevel;
    status: string;
    totalRequested: number;
    matchRatePercent: number;
  }>;
  pendingCount: number;
  criticalCount: number;
  validationNotes: string[];
}

const PRIORITY_WEIGHT: Record<PriorityLevel, number> = {
  CRITICAL: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

export function runReliefOrderRuleBased(
  input: ReliefAgentInput
): { output: ReliefAgentOutput; log: Omit<AgentLogEntry, 'id' | 'missionId'> } {
  const started = performance.now();
  const { incident, reliefOrders, inventory } = input;

  const relevant = reliefOrders
    .filter((o) => o.incidentId === incident.id && o.status !== 'REJECTED')
    .sort((a, b) => PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority]);

  const invById = new Map(inventory.map((i) => [i.id, i]));
  const invByCat = new Map(inventory.map((i) => [i.category, i]));

  const prioritizedOrders = relevant.map((order) => {
    let totalRequested = 0;
    let totalMatchable = 0;

    for (const item of order.items) {
      totalRequested += item.requestedQuantity;
      const stock =
        (item.inventoryId ? invById.get(item.inventoryId) : undefined) ??
        invByCat.get(item.category);
      const avail = stock?.availableQuantity ?? 0;
      totalMatchable += Math.min(avail, item.requestedQuantity);
    }

    const matchRatePercent =
      totalRequested > 0 ? Math.round((totalMatchable / totalRequested) * 100) : 100;

    return {
      orderId: order.id,
      zoneName: order.zoneName,
      priority: order.priority,
      status: order.status,
      totalRequested,
      matchRatePercent,
    };
  });

  const pendingCount = relevant.filter(
    (o) => o.status === 'PENDING' || o.status === 'UNDER REVIEW'
  ).length;
  const criticalCount = relevant.filter((o) => o.priority === 'CRITICAL').length;

  const output: ReliefAgentOutput = {
    prioritizedOrders,
    pendingCount,
    criticalCount,
    validationNotes: [
      `${relevant.length} relief orders linked to incident (${criticalCount} CRITICAL, ${pendingCount} awaiting approval/fulfillment).`,
      'Order line allocations remain pending until a human commander approves the mission.',
    ],
  };

  return {
    output,
    log: {
      incidentId: incident.id,
      agentKey: 'relief',
      agentName: 'Relief Order Agent',
      responsibility:
        'Prioritizes relief requests by zone urgency and validates line quantities against depot stock.',
      status: 'FALLBACK',
      executionMode: 'RULE-BASED FALLBACK',
      durationMs: Math.max(1, Math.round(performance.now() - started)),
      inputSummary: `${relevant.length} active relief orders evaluated for ${incident.title}`,
      outputSummary: `${criticalCount} CRITICAL, ${pendingCount} pending orders ranked for mission bundle.`,
      structuredOutput: output as unknown as Record<string, unknown>,
      errorMessage: null,
      dataSourceLabel: 'AI GENERATED',
      executedAt: new Date().toISOString(),
    },
  };
}
