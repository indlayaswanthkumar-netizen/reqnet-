import { AlertTriangle, CheckCircle2, Clock, Info, ShieldAlert, XCircle } from 'lucide-react';

export function SemanticStatus({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'critical' | 'warning' | 'success' | 'info' | 'neutral';
}) {
  const styles: Record<string, { text: string; Icon: typeof Info }> = {
    critical: { text: 'text-red-400', Icon: ShieldAlert },
    warning: { text: 'text-amber-400', Icon: AlertTriangle },
    success: { text: 'text-emerald-400', Icon: CheckCircle2 },
    info: { text: 'text-cyan-400', Icon: Clock },
    neutral: { text: 'text-slate-300', Icon: Info },
  };
  const { text, Icon } = styles[tone] ?? styles.neutral;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${text}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function ProvenanceTag({ label }: { label: string }) {
  const color =
    label === 'LIVE DATA' || label === 'VERIFIED'
      ? 'text-emerald-400'
      : label === 'AI GENERATED'
      ? 'text-cyan-400'
      : label === 'SIMULATED DATA'
      ? 'text-amber-300'
      : 'text-slate-400';

  return (
    <span className={`font-mono text-[11px] tracking-wide uppercase whitespace-nowrap ${color}`}>
      {label}
    </span>
  );
}

export function priorityTone(priority: string): 'critical' | 'warning' | 'info' | 'neutral' {
  switch (priority) {
    case 'CRITICAL':
      return 'critical';
    case 'HIGH':
      return 'warning';
    case 'MEDIUM':
      return 'info';
    default:
      return 'neutral';
  }
}

export function statusTone(status: string): 'critical' | 'warning' | 'success' | 'info' | 'neutral' {
  switch (status) {
    case 'ACTIVE':
    case 'CRITICAL':
    case 'ERROR':
    case 'REJECTED':
    case 'REPORTED DISRUPTION':
      return 'critical';
    case 'PROPOSED':
    case 'PENDING':
    case 'UNDER REVIEW':
    case 'FALLBACK':
    case 'MAINTENANCE':
    case 'UNVERIFIED ROAD CONDITION':
      return 'warning';
    case 'APPROVED':
    case 'AVAILABLE':
    case 'COMPLETED':
    case 'FULFILLED':
    case 'RESOLVED':
    case 'OPEN':
      return 'success';
    case 'IN_TRANSIT':
    case 'ASSIGNED':
    case 'MONITORING':
    case 'PREPARING':
    case 'RUNNING':
    case 'CANDIDATE ROUTE':
      return 'info';
    default:
      return 'neutral';
  }
}

export function ErrorIcon() {
  return <XCircle className="w-4 h-4 text-red-400 shrink-0" aria-hidden="true" />;
}
