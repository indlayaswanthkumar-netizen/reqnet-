import { useState } from 'react';
import { Bot, Play } from 'lucide-react';
import type { AppStatePayload } from '../types/resqnet';
import { AGENT_DEFINITIONS } from '../utils/constants';
import { formatTimestamp } from '../utils/formatters';
import { executeMissionOrchestration } from '../agents/orchestrator';
import { ProvenanceTag, SemanticStatus, statusTone } from '../components/StatusText';

interface AgentsPageProps {
  state: AppStatePayload;
  token: string | null;
  isDemo?: boolean;
  onRefresh: () => Promise<void>;
  onMissionGenerated: () => void;
  onNotify: (tone: 'success' | 'error' | 'info', msg: string) => void;
}

export function AgentsPage({
  state,
  token,
  isDemo = false,
  onRefresh,
  onMissionGenerated,
  onNotify,
}: AgentsPageProps) {
  const [selectedIncidentId, setSelectedIncidentId] = useState(state.incidents[0]?.id ?? '');
  const [running, setRunning] = useState(false);
  const [lastExecutionBanner, setLastExecutionBanner] = useState<{
    mode: string;
    warnings: string[];
    missionCode: string;
  } | null>(null);
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  const handleRunCoordination = async () => {
    const incident =
      state.incidents.find((i) => i.id === selectedIncidentId) ?? state.incidents[0];
    if (!incident) {
      onNotify('error', 'Create at least one disaster incident before running AI coordination.');
      return;
    }

    setRunning(true);
    try {
      const res = await executeMissionOrchestration({
        incident,
        zones: state.affectedZones.filter((z) => z.incidentId === incident.id),
        inventory: state.inventory,
        vehicles: state.vehicles,
        reliefOrders: state.reliefOrders,
        token,
        isDemo,
      });

      setLastExecutionBanner({
        mode: res.executionMode,
        warnings: res.warnings,
        missionCode: res.mission.missionCode,
      });

      await onRefresh();
      onNotify(
        'success',
        `Generated proposed mission ${res.mission.missionCode} (${res.executionMode}). Review in Mission Control.`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'AI orchestration failed.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Control Header */}
      <div className="flex flex-col justify-between gap-4 rounded-lg border border-[#1E3252] bg-[#0F1A2E] p-5 lg:flex-row lg:items-center">
        <div>
          <h2 className="text-lg font-semibold text-white">AI Agent Command Center</h2>
          <p className="mt-1 text-xs text-slate-400">
            Executes 6 specialized agents via server-side Gemini API with transparent deterministic fallback when unavailable.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <select
            aria-label="Select incident for AI coordination"
            value={selectedIncidentId}
            onChange={(e) => setSelectedIncidentId(e.target.value)}
            className="rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 text-xs text-white focus:border-cyan-500 focus:outline-none"
          >
            {state.incidents.map((inc) => (
              <option key={inc.id} value={inc.id}>
                {inc.title} (Severity {inc.severity}/10)
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={running || state.incidents.length === 0}
            onClick={handleRunCoordination}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-500 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Play className="h-3.5 w-3.5" />
            <span>{running ? 'Executing Swarm...' : 'RUN AI COORDINATION'}</span>
          </button>
        </div>
      </div>

      {lastExecutionBanner && (
        <div className="rounded-lg border border-cyan-500/30 bg-[#0F1A2E] p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-white">
              Coordination Complete: Proposed Mission{' '}
              <span className="font-mono text-cyan-300">{lastExecutionBanner.missionCode}</span>
            </span>
            <div className="flex items-center gap-3">
              <span className="font-mono text-amber-300">{lastExecutionBanner.mode}</span>
              <button
                type="button"
                onClick={onMissionGenerated}
                className="font-semibold text-cyan-400 hover:text-cyan-300"
              >
                Open Mission Control &rarr;
              </button>
            </div>
          </div>
          {lastExecutionBanner.warnings.length > 0 && (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-amber-300">
              {lastExecutionBanner.warnings.map((w, idx) => (
                <li key={idx}>{w}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Six Specialized Agents Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {AGENT_DEFINITIONS.map((def, index) => {
          const latest = state.agentLogs.find(
            (l) => l.agentKey === def.key || l.agentName === def.name
          );
          const currentStatus = running ? 'RUNNING' : latest?.status ?? 'IDLE';

          return (
            <div
              key={def.key}
              className="flex flex-col justify-between rounded-lg border border-[#1E3252] bg-[#0F1A2E] p-5"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Bot className="h-4 w-4 text-cyan-400 shrink-0" />
                    <div>
                      <div className="font-mono text-[11px] text-slate-400">
                        AGENT 0{index + 1}
                      </div>
                      <h3 className="text-sm font-semibold text-white">{def.name}</h3>
                    </div>
                  </div>
                  <SemanticStatus label={currentStatus} tone={statusTone(currentStatus)} />
                </div>

                <p className="mt-3 text-xs leading-relaxed text-slate-400">{def.responsibility}</p>

                {latest && (
                  <div className="mt-4 space-y-2 border-t border-[#1E3252] pt-3 text-xs">
                    <div>
                      <span className="text-slate-500">Input: </span>
                      <span className="text-slate-300">{latest.inputSummary}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">Output: </span>
                      <span className="text-slate-100">{latest.outputSummary}</span>
                    </div>
                    {latest.errorMessage && (
                      <div className="rounded bg-red-950/40 px-2.5 py-1.5 text-[11px] text-red-300">
                        Error / Fallback Notice: {latest.errorMessage}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[#1E3252] pt-3 font-mono text-[11px] text-slate-400">
                <span>
                  {latest ? `${latest.executionMode} · ${latest.durationMs}ms` : 'Awaiting run'}
                </span>
                <span>{latest ? formatTimestamp(latest.executedAt) : '—'}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Execution Timeline & Logs */}
      <div className="rounded-lg border border-[#1E3252] bg-[#0F1A2E] p-5">
        <h3 className="mb-4 text-sm font-semibold text-white">Agent Execution Timeline</h3>
        {state.agentLogs.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">
            No agent runs recorded in this session yet. Click &ldquo;RUN AI COORDINATION&rdquo; above to execute the swarm.
          </p>
        ) : (
          <div className="divide-y divide-[#1E3252]">
            {state.agentLogs.slice(0, 18).map((log) => {
              const expanded = expandedLogId === log.id;
              return (
                <div key={log.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-3">
                      <span className="font-semibold text-white">{log.agentName}</span>
                      <SemanticStatus label={log.status} tone={statusTone(log.status)} />
                      <ProvenanceTag label={log.dataSourceLabel} />
                    </div>
                    <div className="flex items-center gap-3 font-mono text-[11px] text-slate-400">
                      <span>{log.executionMode}</span>
                      <span>{log.durationMs}ms</span>
                      <span>{formatTimestamp(log.executedAt)}</span>
                      <button
                        type="button"
                        onClick={() => setExpandedLogId(expanded ? null : log.id)}
                        className="text-cyan-400 hover:text-cyan-300"
                      >
                        {expanded ? 'Hide JSON' : 'Inspect JSON'}
                      </button>
                    </div>
                  </div>
                  <p className="mt-1 text-xs text-slate-300">{log.outputSummary}</p>
                  {expanded && (
                    <pre className="mt-2 max-h-60 overflow-auto rounded border border-[#1E3252] bg-[#070D19] p-3 font-mono text-[11px] text-cyan-200">
                      {JSON.stringify(log.structuredOutput, null, 2)}
                    </pre>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
