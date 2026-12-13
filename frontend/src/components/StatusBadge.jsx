import { AlertCircle, CheckCircle2, Clock, Loader2, HelpCircle } from 'lucide-react';

const STATUS_MAP = {
  online: { cls: 'badge-green', icon: CheckCircle2, label: 'Verified Online' },
  healthy: { cls: 'badge-green', icon: CheckCircle2, label: 'Healthy' },
  completed: { cls: 'badge-green', icon: CheckCircle2, label: 'Completed' },
  active: { cls: 'badge-green', icon: CheckCircle2, label: 'Observed Active' },
  in_progress: { cls: 'badge-blue', icon: Loader2, label: 'In Progress', spin: true },
  checking: { cls: 'badge-blue', icon: Loader2, label: 'Checking...', spin: true },
  listening: { cls: 'badge-blue', icon: Loader2, label: 'Listening', spin: true },
  waiting: { cls: 'badge-slate', icon: Clock, label: 'Waiting' },
  unverified: { cls: 'badge-amber', icon: HelpCircle, label: 'Not Directly Queried' },
  offline: { cls: 'badge-red', icon: AlertCircle, label: 'Offline / Unreachable' },
  failed: { cls: 'badge-red', icon: AlertCircle, label: 'Failed' },
};

export function StatusBadge({ status, label }) {
  const cfg = STATUS_MAP[status] || STATUS_MAP.waiting;
  const Icon = cfg.icon;
  return (
    <span className={`badge ${cfg.cls}`}>
      <Icon size={13} className={cfg.spin ? 'spin' : ''} />
      {label || cfg.label}
    </span>
  );
}
