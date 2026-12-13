import { Activity, ShieldAlert, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { StatusBadge } from '../components/StatusBadge';

export function ApiMonitorPage() {
  const { activities, clearActivities, apiBaseUrl } = useApp();

  const total = activities.length;
  const successes = activities.filter((a) => a.ok).length;
  const failures = total - successes;
  const avgDuration =
    total > 0 ? Math.round(activities.reduce((sum, a) => sum + (a.durationMs || 0), 0) / total) : 0;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">API Activity Monitor</h1>
          <p className="page-subtitle">
            Live log of requests sent from this browser session to{' '}
            <code className="mono">{apiBaseUrl}</code>. Tokens, Authorization headers, and passwords are never recorded.
          </p>
        </div>
        <button type="button" className="btn btn-ghost" onClick={clearActivities} disabled={total === 0}>
          <Trash2 size={15} />
          Clear Activity Log
        </button>
      </div>

      <div className="grid grid-4" style={{ marginBottom: 20 }}>
        <div className="card">
          <div className="card-meta">Total Requests</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 700, marginTop: 6 }}>{total}</div>
        </div>
        <div className="card">
          <div className="card-meta">Successful Responses</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 700, marginTop: 6, color: '#6ee7b7' }}>{successes}</div>
        </div>
        <div className="card">
          <div className="card-meta">Failed / Network Errors</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 700, marginTop: 6, color: failures ? '#fca5a5' : '#94a3b8' }}>
            {failures}
          </div>
        </div>
        <div className="card">
          <div className="card-meta">Average Latency</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 700, marginTop: 6 }}>{avgDuration} ms</div>
        </div>
      </div>

      <div className="alert alert-info" style={{ marginBottom: 18 }}>
        <ShieldAlert size={17} style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          Security guard active: Bearer JWTs, cookies, request passwords, and AWS secrets are intentionally omitted
          from this monitor.
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            <Activity size={18} color="#93c5fd" />
            Recent API Calls ({total})
          </h3>
        </div>

        {total === 0 ? (
          <p className="card-meta" style={{ margin: 0 }}>
            No requests recorded yet. Trigger a health check, login, or ride operation to inspect live calls.
          </p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Method</th>
                  <th>Endpoint</th>
                  <th>Status</th>
                  <th>Duration</th>
                  <th>Outcome</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {activities.map((item) => (
                  <tr key={item.id}>
                    <td className="mono" style={{ fontSize: '0.78rem', color: '#94a3b8', whiteSpace: 'nowrap' }}>
                      {new Date(item.timestamp).toLocaleTimeString()}
                    </td>
                    <td>
                      <span className="badge badge-blue mono">{item.method}</span>
                    </td>
                    <td className="mono" style={{ fontSize: '0.82rem' }}>
                      {item.endpoint}
                    </td>
                    <td className="mono">{item.status || 'ERR'}</td>
                    <td className="mono">{item.durationMs} ms</td>
                    <td>
                      <StatusBadge
                        status={item.ok ? 'completed' : 'failed'}
                        label={item.ok ? 'Success' : 'Failure'}
                      />
                    </td>
                    <td className="card-meta">{item.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
