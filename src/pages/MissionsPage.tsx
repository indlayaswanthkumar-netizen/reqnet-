import { useState } from 'react';
import { Check, Eye, ShieldAlert, X } from 'lucide-react';
import type { Mission } from '../types/resqnet';
import { formatNumber, formatTimestamp } from '../utils/formatters';
import { apiService } from '../services/api.service';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ProvenanceTag, SemanticStatus, priorityTone, statusTone } from '../components/StatusText';

interface MissionsPageProps {
  missions: Mission[];
  mode: 'DEMO' | 'CONNECTED';
  token: string | null;
  onRefresh: () => Promise<void>;
  onNotify: (tone: 'success' | 'error' | 'info', msg: string) => void;
}

export function MissionsPage({
  missions,
  mode,
  token,
  onRefresh,
  onNotify,
}: MissionsPageProps) {
  const [selectedMission, setSelectedMission] = useState<Mission | null>(null);
  const [decisionTarget, setDecisionTarget] = useState<{
    mission: Mission;
    decision: 'APPROVE' | 'REJECT';
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const handleDecision = async (notes: string) => {
    if (!decisionTarget) return;
    setBusy(true);
    try {
      if (decisionTarget.decision === 'APPROVE') {
        await apiService.approveMission(
          decisionTarget.mission.id,
          notes,
          token,
          mode === 'CONNECTED'
        );
        onNotify(
          'success',
          `Mission ${decisionTarget.mission.missionCode} approved. Inventory committed & vehicle assigned (simulation dispatch only).`
        );
      } else {
        await apiService.rejectMission(
          decisionTarget.mission.id,
          notes,
          token,
          mode === 'CONNECTED'
        );
        onNotify(
          'info',
          `Mission ${decisionTarget.mission.missionCode} rejected. No stock or vehicles were altered.`
        );
      }
      setDecisionTarget(null);
      setSelectedMission(null);
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Mission decision failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-amber-500/30 bg-[#0F1A2E] px-5 py-4">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-5 w-5 text-amber-400 shrink-0" />
          <div>
            <h2 className="text-base font-semibold text-white">
              Human-in-the-Loop Mission Control
            </h2>
            <p className="mt-0.5 text-xs text-slate-300">
              AI-generated missions are proposals only. Inventory deductions and vehicle assignments occur atomically ONLY upon authorized human approval. Approval in this software does not execute real-world vehicle dispatch.
            </p>
          </div>
        </div>
      </div>

      {missions.length === 0 ? (
        <div className="rounded-lg border border-[#1E3252] bg-[#0F1A2E] p-10 text-center text-xs text-slate-400">
          No missions proposed yet. Visit the AI Agent Swarm page to coordinate a disaster response mission.
        </div>
      ) : (
        <div className="space-y-4">
          {missions.map((m) => (
            <div
              key={m.id}
              className="rounded-lg border border-[#1E3252] bg-[#0F1A2E] p-5"
            >
              <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono text-sm font-bold text-white">
                      {m.missionCode}
                    </span>
                    <SemanticStatus
                      label={m.approvalStatus}
                      tone={statusTone(m.approvalStatus)}
                    />
                    <SemanticStatus label={m.priority} tone={priorityTone(m.priority)} />
                    <ProvenanceTag label={m.dataSourceLabel} />
                    <span className="font-mono text-[11px] text-slate-400">
                      {m.executionMode}
                    </span>
                  </div>

                  <div className="text-sm font-medium text-slate-100">
                    {m.incidentTitle} &rarr; {m.destinationName}
                  </div>
                  <p className="max-w-3xl text-xs leading-relaxed text-slate-300">
                    {m.aiSummary}
                  </p>

                  <div className="flex flex-wrap gap-5 pt-1 font-mono text-xs text-slate-400">
                    <span>
                      Vehicle: {m.recommendedVehicleCallsign ?? 'None'}{' '}
                      {m.recommendedVehicleType ? `(${m.recommendedVehicleType})` : ''}
                    </span>
                    <span>
                      Route: {m.routeAssessment?.routeLabel ?? 'UNVERIFIED ROAD CONDITION'} ·{' '}
                      {m.distanceKm ?? '—'} km
                    </span>
                    <span>Est. Duration: {m.estimatedDurationMins ?? '—'} mins</span>
                    <span>Created: {formatTimestamp(m.createdAt)}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedMission(selectedMission?.id === m.id ? null : m)
                    }
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#1E3252] bg-[#132038] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-[#192A47]"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>{selectedMission?.id === m.id ? 'Hide Details' : 'Inspect'}</span>
                  </button>

                  {m.approvalStatus === 'PROPOSED' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setDecisionTarget({ mission: m, decision: 'APPROVE' })}
                        className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDecisionTarget({ mission: m, decision: 'REJECT' })}
                        className="inline-flex items-center gap-1.5 rounded-md border border-red-500/40 bg-red-950/30 px-3.5 py-2 text-xs font-semibold text-red-300 hover:bg-red-950/60"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Reject</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {selectedMission?.id === m.id && (
                <div className="mt-5 border-t border-[#1E3252] pt-4 space-y-4">
                  <div>
                    <h4 className="mb-2 text-xs font-semibold text-white">
                      Proposed Supply Allocation Breakdown
                    </h4>
                    <div className="overflow-x-auto rounded border border-[#1E3252]">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#0B1324] text-slate-400">
                          <tr>
                            <th className="px-3 py-2 font-medium">Supply Item</th>
                            <th className="px-3 py-2 font-medium text-right">Required</th>
                            <th className="px-3 py-2 font-medium text-right">Allocated</th>
                            <th className="px-3 py-2 font-medium text-right">Shortage</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1E3252]">
                          {m.items.map((item) => (
                            <tr key={item.id}>
                              <td className="px-3 py-2 text-slate-200">{item.itemName}</td>
                              <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-300">
                                {formatNumber(item.requiredQuantity)} {item.unit}
                              </td>
                              <td className="px-3 py-2 text-right font-mono tabular-nums text-cyan-300">
                                {formatNumber(item.allocatedQuantity)} {item.unit}
                              </td>
                              <td
                                className={`px-3 py-2 text-right font-mono tabular-nums ${
                                  item.shortageQuantity > 0 ? 'text-red-400' : 'text-emerald-400'
                                }`}
                              >
                                {formatNumber(item.shortageQuantity)} {item.unit}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {m.routeAssessment && (
                    <div className="rounded border border-[#1E3252] bg-[#0B1324] p-3 text-xs text-slate-300">
                      <div className="font-semibold text-white">
                        Route Assessment ({m.routeAssessment.routeLabel})
                      </div>
                      <div className="mt-1">
                        {m.routeAssessment.originName} &rarr; {m.routeAssessment.destinationName}
                      </div>
                      <div className="mt-1 text-amber-300">{m.routeAssessment.disruptionNotes}</div>
                      <div className="mt-1 text-slate-400">
                        Weather: {m.routeAssessment.weatherNotes}
                      </div>
                    </div>
                  )}

                  {m.reviewedBy && (
                    <div className="text-xs text-slate-400">
                      Reviewed by <span className="text-white">{m.reviewedBy}</span> at{' '}
                      <span className="font-mono">{formatTimestamp(m.reviewedAt)}</span> —{' '}
                      {m.reviewNotes}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(decisionTarget)}
        title={
          decisionTarget?.decision === 'APPROVE'
            ? `Approve Mission ${decisionTarget.mission.missionCode}`
            : `Reject Mission ${decisionTarget?.mission.missionCode}`
        }
        description={
          decisionTarget?.decision === 'APPROVE'
            ? 'Approving commits proposed supply deductions from warehouse stock and marks the recommended vehicle as ASSIGNED. Approval does not physically dispatch a vehicle.'
            : 'Rejecting marks this proposal as REJECTED. No inventory or fleet records will be modified.'
        }
        confirmLabel={decisionTarget?.decision === 'APPROVE' ? 'Confirm Approval' : 'Confirm Rejection'}
        tone={decisionTarget?.decision === 'REJECT' ? 'danger' : 'primary'}
        withNotes
        busy={busy}
        onConfirm={handleDecision}
        onCancel={() => setDecisionTarget(null)}
      />
    </div>
  );
}
