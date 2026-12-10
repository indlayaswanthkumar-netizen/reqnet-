import { useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import type {
  AffectedZone,
  Incident,
  InventoryItem,
  PriorityLevel,
  ReliefOrder,
  ReliefOrderStatus,
} from '../types/resqnet';
import { PRIORITY_LEVELS, RELIEF_ORDER_STATUSES } from '../utils/constants';
import { formatNumber, formatTimestamp } from '../utils/formatters';
import { validatePositiveInt } from '../utils/validation';
import { apiService } from '../services/api.service';
import { ProvenanceTag, SemanticStatus, priorityTone, statusTone } from '../components/StatusText';

interface ReliefOrdersPageProps {
  orders: ReliefOrder[];
  incidents: Incident[];
  zones: AffectedZone[];
  inventory: InventoryItem[];
  token: string | null;
  isDemo?: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (tone: 'success' | 'error' | 'info', msg: string) => void;
}

export function ReliefOrdersPage({
  orders,
  incidents,
  zones,
  inventory,
  token,
  isDemo = false,
  onRefresh,
  onNotify,
}: ReliefOrdersPageProps) {
  const [showForm, setShowForm] = useState(false);
  const [incidentId, setIncidentId] = useState(incidents[0]?.id ?? '');
  const [zoneName, setZoneName] = useState('');
  const [requesterName, setRequesterName] = useState('');
  const [priority, setPriority] = useState<PriorityLevel>('HIGH');
  const [selectedInventoryId, setSelectedInventoryId] = useState(inventory[0]?.id ?? '');
  const [requestedQuantity, setRequestedQuantity] = useState('250');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const matchingZones = zones.filter((z) => z.incidentId === incidentId);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const qty = Number(requestedQuantity);
    const qtyErr = validatePositiveInt(qty, 'Requested quantity');
    if (qtyErr) {
      onNotify('error', qtyErr);
      return;
    }
    const invItem = inventory.find((i) => i.id === selectedInventoryId);
    if (!invItem) {
      onNotify('error', 'Select a valid supply item.');
      return;
    }

    setBusy(true);
    try {
      await apiService.createReliefOrder(
        {
          incidentId: incidentId || incidents[0]?.id,
          zoneName: zoneName.trim() || matchingZones[0]?.zoneName || 'Field Sector A',
          requesterName: requesterName.trim(),
          priority,
          notes: notes.trim(),
          items: [
            {
              inventoryId: invItem.id,
              itemName: invItem.itemName,
              category: invItem.category,
              requestedQuantity: qty,
              unit: invItem.unit,
            },
          ],
        },
        token,
        isDemo
      );
      onNotify('success', 'Relief request submitted for commander review.');
      setShowForm(false);
      setZoneName('');
      setRequesterName('');
      setNotes('');
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to create relief order.');
    } finally {
      setBusy(false);
    }
  };

  const handleStatusUpdate = async (order: ReliefOrder, nextStatus: ReliefOrderStatus) => {
    setBusy(true);
    try {
      await apiService.updateReliefOrder(order.id, { status: nextStatus }, token, isDemo);
      onNotify('success', `Relief request for ${order.zoneName} set to ${nextStatus}.`);
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update order status.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-semibold text-white">Relief Requests &amp; Orders</h2>
          <p className="text-xs text-slate-400">
            Receive, validate, and prioritize supply requests from field camps and district relief leads.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-2 rounded-md bg-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-500 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>New Relief Request</span>
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-lg border border-[#1E3252] bg-[#0F1A2E] p-5 space-y-4"
        >
          <h3 className="text-sm font-semibold text-white">Submit Relief Supply Request</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs text-slate-300">Linked Incident</label>
              <select
                value={incidentId}
                onChange={(e) => setIncidentId(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
              >
                {incidents.map((inc) => (
                  <option key={inc.id} value={inc.id}>
                    {inc.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-300">Affected Zone / Camp</label>
              <input
                type="text"
                required
                value={zoneName}
                onChange={(e) => setZoneName(e.target.value)}
                placeholder={matchingZones[0]?.zoneName ?? 'Ward 4 Relief Camp'}
                className="mt-1 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300">Requester / Nodal Lead</label>
              <input
                type="text"
                required
                value={requesterName}
                onChange={(e) => setRequesterName(e.target.value)}
                placeholder="District Relief Officer"
                className="mt-1 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300">Requested Supply Item</label>
              <select
                value={selectedInventoryId}
                onChange={(e) => setSelectedInventoryId(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
              >
                {inventory.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.itemName} (Avail: {inv.availableQuantity} {inv.unit})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-300">Required Quantity</label>
              <input
                type="number"
                min={1}
                required
                value={requestedQuantity}
                onChange={(e) => setRequestedQuantity(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 font-mono text-sm text-white focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300">Urgency Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                className="mt-1 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
              >
                {PRIORITY_LEVELS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-300">Operational Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Access constraints or shelter headcount details..."
              className="mt-1 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-md border border-[#1E3252] bg-[#132038] px-4 py-2 text-xs font-medium text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-md bg-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-500 disabled:opacity-50"
            >
              {busy ? 'Submitting...' : 'Submit Relief Order'}
            </button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-lg border border-[#1E3252] bg-[#0F1A2E]">
        <table className="w-full min-w-[860px] text-left text-xs">
          <thead className="border-b border-[#1E3252] bg-[#0B1324] text-slate-400">
            <tr>
              <th className="px-4 py-3 font-medium">Zone / Requester</th>
              <th className="px-4 py-3 font-medium">Requested Supplies</th>
              <th className="px-4 py-3 font-medium">Priority</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Source</th>
              <th className="px-4 py-3 font-medium">Created</th>
              <th className="px-4 py-3 font-medium text-right">Update Progress</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1E3252]">
            {orders.map((ord) => (
              <tr key={ord.id} className="hover:bg-[#132038]/60">
                <td className="px-4 py-3.5">
                  <div className="font-medium text-white">{ord.zoneName}</div>
                  <div className="mt-0.5 text-[11px] text-slate-400">{ord.requesterName}</div>
                </td>
                <td className="px-4 py-3.5">
                  <div className="space-y-1">
                    {ord.items.map((it) => (
                      <div key={it.id} className="text-slate-200">
                        <span className="font-mono tabular-nums text-cyan-300">
                          {formatNumber(it.requestedQuantity)} {it.unit}
                        </span>{' '}
                        · {it.itemName}
                      </div>
                    ))}
                  </div>
                </td>
                <td className="px-4 py-3.5">
                  <SemanticStatus label={ord.priority} tone={priorityTone(ord.priority)} />
                </td>
                <td className="px-4 py-3.5">
                  <SemanticStatus label={ord.status} tone={statusTone(ord.status)} />
                </td>
                <td className="px-4 py-3.5">
                  <ProvenanceTag label={ord.dataSourceLabel} />
                </td>
                <td className="px-4 py-3.5 font-mono tabular-nums text-slate-400">
                  {formatTimestamp(ord.createdAt)}
                </td>
                <td className="px-4 py-3.5 text-right">
                  <select
                    aria-label={`Order status for ${ord.zoneName}`}
                    value={ord.status}
                    disabled={busy}
                    onChange={(e) =>
                      handleStatusUpdate(ord, e.target.value as ReliefOrderStatus)
                    }
                    className="rounded border border-[#1E3252] bg-[#070D19] px-2.5 py-1.5 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
                  >
                    {RELIEF_ORDER_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
