import { useMemo, useState, type FormEvent } from 'react';
import { Edit2, Plus, Search, Trash2 } from 'lucide-react';
import type { InventoryItem, ReliefOrder, SupplyCategory } from '../types/resqnet';
import { SUPPLY_CATEGORIES, WAREHOUSE_HUBS } from '../utils/constants';
import { formatNumber } from '../utils/formatters';
import { validateNonNegativeInt } from '../utils/validation';
import { apiService } from '../services/api.service';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ProvenanceTag, SemanticStatus } from '../components/StatusText';

interface InventoryPageProps {
  inventory: InventoryItem[];
  reliefOrders: ReliefOrder[];
  token: string | null;
  isDemo?: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (tone: 'success' | 'error' | 'info', msg: string) => void;
}

export function InventoryPage({
  inventory,
  reliefOrders,
  token,
  isDemo = false,
  onRefresh,
  onNotify,
}: InventoryPageProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<InventoryItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<InventoryItem | null>(null);
  const [busy, setBusy] = useState(false);

  const [sku, setSku] = useState('');
  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState<SupplyCategory>('Drinking Water');
  const [warehouseName, setWarehouseName] = useState(WAREHOUSE_HUBS[0].name);
  const [availableQuantity, setAvailableQuantity] = useState('500');
  const [minimumThreshold, setMinimumThreshold] = useState('200');
  const [unit, setUnit] = useState('units');

  // Compute pending demand per inventory ID / category
  const demandMap = useMemo(() => {
    const byId = new Map<string, number>();
    for (const order of reliefOrders) {
      if (order.status === 'REJECTED' || order.status === 'FULFILLED') continue;
      for (const line of order.items) {
        if (line.inventoryId) {
          byId.set(
            line.inventoryId,
            (byId.get(line.inventoryId) ?? 0) +
              Math.max(0, line.requestedQuantity - line.allocatedQuantity)
          );
        }
      }
    }
    return byId;
  }, [reliefOrders]);

  const filtered = useMemo(() => {
    return inventory.filter((item) => {
      const matchesCat = categoryFilter === 'ALL' || item.category === categoryFilter;
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        item.itemName.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.warehouseName.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [inventory, categoryFilter, search]);

  const openAdd = () => {
    setEditing(null);
    setSku('');
    setItemName('');
    setCategory('Drinking Water');
    setWarehouseName(WAREHOUSE_HUBS[0].name);
    setAvailableQuantity('500');
    setMinimumThreshold('200');
    setUnit('units');
    setShowForm(true);
  };

  const openEdit = (item: InventoryItem) => {
    setEditing(item);
    setSku(item.sku);
    setItemName(item.itemName);
    setCategory(item.category);
    setWarehouseName(item.warehouseName);
    setAvailableQuantity(String(item.availableQuantity));
    setMinimumThreshold(String(item.minimumThreshold));
    setUnit(item.unit);
    setShowForm(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const qty = Number(availableQuantity);
    const minT = Number(minimumThreshold);
    const qtyErr = validateNonNegativeInt(qty, 'Available quantity');
    if (qtyErr) {
      onNotify('error', qtyErr);
      return;
    }
    const minErr = validateNonNegativeInt(minT, 'Minimum threshold');
    if (minErr) {
      onNotify('error', minErr);
      return;
    }

    const hub = WAREHOUSE_HUBS.find((h) => h.name === warehouseName) ?? WAREHOUSE_HUBS[0];
    setBusy(true);
    try {
      if (editing) {
        await apiService.updateInventoryItem(
          editing.id,
          {
            itemName: itemName.trim(),
            category,
            warehouseName,
            availableQuantity: qty,
            minimumThreshold: minT,
            unit: unit.trim(),
          },
          token,
          isDemo
        );
        onNotify('success', `Updated stock for ${editing.sku}.`);
      } else {
        await apiService.createInventoryItem(
          {
            sku: sku.trim().toUpperCase(),
            itemName: itemName.trim(),
            category,
            warehouseName,
            warehouseLat: hub.latitude,
            warehouseLng: hub.longitude,
            availableQuantity: qty,
            minimumThreshold: minT,
            unit: unit.trim(),
          },
          token,
          isDemo
        );
        onNotify('success', `Added supply SKU ${sku.trim().toUpperCase()}.`);
      }
      setShowForm(false);
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Inventory save failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await apiService.deleteInventoryItem(deleteTarget.id, token, isDemo);
      onNotify('success', `Removed ${deleteTarget.sku} from inventory.`);
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to delete supply item.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-semibold text-white">Supply &amp; Warehouse Inventory</h2>
          <p className="text-xs text-slate-400">
            Shortage = max(0, Required Demand − Available Stock). Stock is never deducted until human mission approval.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-2 rounded-md bg-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-500 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>Add Supply SKU</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by item name, SKU, or warehouse..."
            className="w-full rounded-md border border-[#1E3252] bg-[#0F1A2E] py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-md border border-[#1E3252] bg-[#0F1A2E] px-3 py-2 text-xs text-white focus:border-cyan-500 focus:outline-none"
        >
          <option value="ALL">All Categories</option>
          {SUPPLY_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-lg border border-[#1E3252] bg-[#0F1A2E] p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">
              {editing ? `Edit ${editing.sku}` : 'Register New Supply Item'}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-xs text-slate-400 hover:text-white"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {!editing && (
              <div>
                <label className="block text-xs text-slate-300">SKU Code</label>
                <input
                  type="text"
                  required
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  placeholder="MED-KIT-09"
                  className="mt-1 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 font-mono text-sm text-white focus:border-cyan-500 focus:outline-none"
                />
              </div>
            )}
            <div>
              <label className="block text-xs text-slate-300">Item Name</label>
              <input
                type="text"
                required
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as SupplyCategory)}
                className="mt-1 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
              >
                {SUPPLY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-300">Warehouse Hub</label>
              <select
                value={warehouseName}
                onChange={(e) => setWarehouseName(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
              >
                {WAREHOUSE_HUBS.map((h) => (
                  <option key={h.name} value={h.name}>
                    {h.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-300">Available Quantity</label>
              <input
                type="number"
                min={0}
                required
                value={availableQuantity}
                onChange={(e) => setAvailableQuantity(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 font-mono text-sm text-white focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300">Minimum Threshold</label>
              <input
                type="number"
                min={0}
                required
                value={minimumThreshold}
                onChange={(e) => setMinimumThreshold(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 font-mono text-sm text-white focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300">Unit</label>
              <input
                type="text"
                required
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
              />
            </div>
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
              {busy ? 'Saving...' : editing ? 'Update Stock' : 'Add SKU'}
            </button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-lg border border-[#1E3252] bg-[#0F1A2E]">
        <table className="w-full min-w-[820px] text-left text-xs">
          <thead className="border-b border-[#1E3252] bg-[#0B1324] text-slate-400">
            <tr>
              <th className="px-4 py-3 font-medium">SKU / Item</th>
              <th className="px-4 py-3 font-medium">Category</th>
              <th className="px-4 py-3 font-medium">Warehouse</th>
              <th className="px-4 py-3 font-medium text-right">Available</th>
              <th className="px-4 py-3 font-medium text-right">Active Demand</th>
              <th className="px-4 py-3 font-medium text-right">Shortage</th>
              <th className="px-4 py-3 font-medium">Stock Status</th>
              <th className="px-4 py-3 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1E3252]">
            {filtered.map((item) => {
              const required = demandMap.get(item.id) ?? 0;
              const shortage = Math.max(0, required - item.availableQuantity);
              const isLow = item.availableQuantity <= item.minimumThreshold;

              return (
                <tr key={item.id} className="hover:bg-[#132038]/60">
                  <td className="px-4 py-3.5">
                    <div className="font-medium text-white">{item.itemName}</div>
                    <div className="mt-0.5 flex items-center gap-2 font-mono text-[11px] text-slate-400">
                      <span>{item.sku}</span>
                      <span aria-hidden="true">·</span>
                      <ProvenanceTag label={item.dataSourceLabel} />
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-slate-300">{item.category}</td>
                  <td className="px-4 py-3.5 text-slate-300">{item.warehouseName}</td>
                  <td className="px-4 py-3.5 text-right font-mono tabular-nums text-white">
                    {formatNumber(item.availableQuantity)} {item.unit}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-300">
                    {formatNumber(required)} {item.unit}
                  </td>
                  <td
                    className={`px-4 py-3.5 text-right font-mono tabular-nums font-semibold ${
                      shortage > 0 ? 'text-red-400' : 'text-emerald-400'
                    }`}
                  >
                    {formatNumber(shortage)} {item.unit}
                  </td>
                  <td className="px-4 py-3.5">
                    {shortage > 0 ? (
                      <SemanticStatus label="SHORTAGE" tone="critical" />
                    ) : isLow ? (
                      <SemanticStatus label="LOW STOCK" tone="warning" />
                    ) : (
                      <SemanticStatus label="ADEQUATE" tone="success" />
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        title="Edit Stock"
                        className="rounded p-1.5 text-slate-300 hover:bg-[#192A47]"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        title="Delete SKU"
                        className="rounded p-1.5 text-red-400 hover:bg-red-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove Supply SKU"
        description={`Confirm removal of "${deleteTarget?.itemName}" (${deleteTarget?.sku}) from depot inventory.`}
        confirmLabel="Remove Item"
        tone="danger"
        busy={busy}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
