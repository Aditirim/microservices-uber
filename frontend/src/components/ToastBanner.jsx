import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export function ToastBanner({ toast, onDismiss }) {
  if (!toast) return null;

  const map = {
    success: { cls: 'alert-success', Icon: CheckCircle2 },
    error: { cls: 'alert-error', Icon: AlertCircle },
    warn: { cls: 'alert-warn', Icon: AlertCircle },
    info: { cls: 'alert-info', Icon: Info },
  };
  const { cls, Icon } = map[toast.type] || map.info;

  return (
    <div className="toast-container" role="status" aria-live="polite">
      <div className={`alert ${cls}`} style={{ boxShadow: '0 14px 32px rgba(0,0,0,0.55)' }}>
        <Icon size={18} style={{ flexShrink: 0, marginTop: 2 }} />
        <div style={{ flex: 1 }}>{toast.message}</div>
        <button
          type="button"
          onClick={onDismiss}
          className="btn btn-ghost btn-sm"
          aria-label="Dismiss notification"
          style={{ padding: 4 }}
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
