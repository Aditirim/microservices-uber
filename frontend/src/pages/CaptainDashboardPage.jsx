import { useCallback, useState } from 'react';
import { Car, CheckCircle2, LogOut, Radio, RefreshCw, StopCircle, ToggleLeft, ToggleRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { uberApi } from '../services/uberApi';
import { AuthFormCard } from '../components/AuthFormCard';
import { StatusBadge } from '../components/StatusBadge';
import { useLongPoll } from '../hooks/useLongPoll';

export function CaptainDashboardPage() {
  const {
    captainSession,
    setAuthenticatedCaptain,
    logoutCaptainSession,
    incomingRide,
    setIncomingRide,
    setCurrentRide,
    notify,
  } = useApp();

  const [authBusy, setAuthBusy] = useState(false);
  const [profileBusy, setProfileBusy] = useState(false);
  const [toggleBusy, setToggleBusy] = useState(false);
  const [acceptBusy, setAcceptBusy] = useState(false);
  const [acceptedResult, setAcceptedResult] = useState(null);
  const [logoutNote, setLogoutNote] = useState('');

  const pollNewRideFn = useCallback(
    (signal) => uberApi.waitNewRide(captainSession.token, signal),
    [captainSession.token]
  );
  const ridePoll = useLongPoll(pollNewRideFn);

  const handleRegister = async (payload) => {
    setAuthBusy(true);
    try {
      const res = await uberApi.registerCaptain(payload);
      setAuthenticatedCaptain(res.data.token, res.data.newcaptain);
      setLogoutNote('');
      notify('success', 'Captain registered and authenticated.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogin = async (payload) => {
    setAuthBusy(true);
    try {
      const res = await uberApi.loginCaptain(payload);
      setAuthenticatedCaptain(res.data.token, res.data.captain);
      setLogoutNote('');
      notify('success', 'Signed in as Captain.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRefreshProfile = async () => {
    setProfileBusy(true);
    try {
      const res = await uberApi.getCaptainProfile(captainSession.token);
      setAuthenticatedCaptain(captainSession.token, res.data);
      notify('success', 'Captain profile refreshed.');
    } catch (err) {
      notify('error', err?.message || 'Failed to fetch captain profile.');
    } finally {
      setProfileBusy(false);
    }
  };

  const handleToggleAvailability = async () => {
    setToggleBusy(true);
    try {
      const res = await uberApi.toggleCaptainAvailability(captainSession.token);
      setAuthenticatedCaptain(captainSession.token, res.data);
      notify('success', `Availability set to ${res.data.isAvailable ? 'Available' : 'Offline'}.`);
    } catch (err) {
      notify('error', err?.message || 'Failed to toggle availability.');
    } finally {
      setToggleBusy(false);
    }
  };

  const handleStartListening = async () => {
    setAcceptedResult(null);
    try {
      const res = await ridePoll.start();
      if (res && res.status === 200 && res.data) {
        setIncomingRide(res.data);
        notify('success', `Incoming ride ${res.data._id} received via RabbitMQ!`);
      }
    } catch (err) {
      notify('error', err?.message || 'Error while listening for new rides.');
    }
  };

  const handleAcceptRide = async () => {
    if (!incomingRide?._id) return;
    setAcceptBusy(true);
    try {
      const res = await uberApi.acceptRide(captainSession.token, incomingRide._id);
      setAcceptedResult(res.data);
      setCurrentRide(res.data);
      notify('success', `Ride ${res.data._id} accepted and ride-accepted published to RabbitMQ!`);
    } catch (err) {
      notify('error', err?.message || 'Failed to accept ride.');
    } finally {
      setAcceptBusy(false);
    }
  };

  const handleLogout = async () => {
    ridePoll.stop();
    const result = await logoutCaptainSession();
    setLogoutNote(result.detail);
    notify(result.serverLogoutOk ? 'success' : 'warn', result.detail);
  };

  const isAvailable = Boolean(captainSession.profile?.isAvailable);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Captain Dashboard</h1>
          <p className="page-subtitle">
            Manage driver availability, listen for incoming <code className="mono">new-ride</code> RabbitMQ events
            using controlled 30-second long polling, and accept rides.
          </p>
        </div>
        {captainSession.token && (
          <button type="button" className="btn btn-danger" onClick={handleLogout}>
            <LogOut size={16} />
            Logout Captain
          </button>
        )}
      </div>

      {logoutNote && (
        <div className="alert alert-warn" style={{ marginBottom: 18 }}>
          {logoutNote}
        </div>
      )}

      {!captainSession.token ? (
        <div style={{ maxWidth: 520 }}>
          <AuthFormCard
            roleLabel="Captain"
            onRegister={handleRegister}
            onLogin={handleLogin}
            busy={authBusy}
          />
        </div>
      ) : (
        <div className="grid grid-2">
          {/* Profile & Availability */}
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">
                <Car size={18} color="#93c5fd" />
                Captain Profile &amp; Availability
              </h3>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handleRefreshProfile}
                disabled={profileBusy}
              >
                <RefreshCw size={14} className={profileBusy ? 'spin' : ''} />
                Refresh
              </button>
            </div>

            <div className="kv-list" style={{ marginBottom: 16 }}>
              <div className="kv-row">
                <span className="kv-label">Captain ID</span>
                <span className="kv-value mono">{captainSession.profile?._id || '—'}</span>
              </div>
              <div className="kv-row">
                <span className="kv-label">Name</span>
                <span className="kv-value">{captainSession.profile?.name || '—'}</span>
              </div>
              <div className="kv-row">
                <span className="kv-label">Email</span>
                <span className="kv-value">{captainSession.profile?.email || '—'}</span>
              </div>
              <div className="kv-row">
                <span className="kv-label">Availability</span>
                <span className="kv-value">
                  <StatusBadge
                    status={isAvailable ? 'completed' : 'waiting'}
                    label={isAvailable ? 'Available' : 'Offline'}
                  />
                </span>
              </div>
            </div>

            <button
              type="button"
              className={`btn ${isAvailable ? 'btn-ghost' : 'btn-success'}`}
              onClick={handleToggleAvailability}
              disabled={toggleBusy}
              style={{ width: '100%' }}
            >
              {isAvailable ? <ToggleRight size={18} /> : <ToggleLeft size={18} />}
              {toggleBusy
                ? 'Updating...'
                : isAvailable
                  ? 'Set Offline (PATCH /captain/toggle-availability)'
                  : 'Go Online / Available (PATCH /captain/toggle-availability)'}
            </button>
          </div>

          {/* Long-Polling Listener */}
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">
                <Radio size={18} color="#6ee7b7" />
                Incoming Ride Listener
              </h3>
              <StatusBadge
                status={
                  ridePoll.isListening
                    ? 'listening'
                    : incomingRide
                      ? 'completed'
                      : ridePoll.error
                        ? 'failed'
                        : 'waiting'
                }
                label={ridePoll.isListening ? 'Listening (30s)' : incomingRide ? 'Ride Received' : 'Idle'}
              />
            </div>

            <p className="card-meta" style={{ marginTop: 0 }}>
              Calls <code className="mono">GET /captain/new-ride</code> (30s long poll) to consume from RabbitMQ queue{' '}
              <code className="mono">new-ride</code>.
            </p>

            <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleStartListening}
                disabled={ridePoll.isListening}
              >
                <Radio size={15} />
                Start Listening
              </button>
              {ridePoll.isListening && (
                <button type="button" className="btn btn-danger" onClick={ridePoll.stop}>
                  <StopCircle size={15} />
                  Stop Listening
                </button>
              )}
            </div>

            <div className="alert alert-info" style={{ marginBottom: 12 }}>
              {ridePoll.statusMessage}
            </div>

            {ridePoll.error && <div className="alert alert-error">{ridePoll.error}</div>}
          </div>

          {/* Incoming Ride & Accept Action */}
          <div className="card" style={{ gridColumn: '1 / -1' }}>
            <div className="card-header">
              <h3 className="card-title">Incoming Ride Details</h3>
              {incomingRide && (
                <StatusBadge
                  status={acceptedResult ? 'completed' : 'in_progress'}
                  label={acceptedResult ? `Status: ${acceptedResult.status}` : `Status: ${incomingRide.status}`}
                />
              )}
            </div>

            {!incomingRide ? (
              <p className="card-meta" style={{ margin: 0 }}>
                No ride received yet. Click <strong>Start Listening</strong> above, then create a ride from the User
                Dashboard (or use the Live Ride Demo page).
              </p>
            ) : (
              <div className="grid grid-2" style={{ alignItems: 'start' }}>
                <div className="kv-list">
                  <div className="kv-row">
                    <span className="kv-label">Ride ID</span>
                    <span className="kv-value mono">{incomingRide._id}</span>
                  </div>
                  <div className="kv-row">
                    <span className="kv-label">User ID</span>
                    <span className="kv-value mono">{incomingRide.user}</span>
                  </div>
                  <div className="kv-row">
                    <span className="kv-label">Pickup</span>
                    <span className="kv-value">{incomingRide.pickup}</span>
                  </div>
                  <div className="kv-row">
                    <span className="kv-label">Destination</span>
                    <span className="kv-value">{incomingRide.destination}</span>
                  </div>
                </div>

                <div className="form-stack">
                  <button
                    type="button"
                    className="btn btn-success"
                    onClick={handleAcceptRide}
                    disabled={acceptBusy || Boolean(acceptedResult)}
                  >
                    <CheckCircle2 size={16} />
                    {acceptBusy
                      ? 'Accepting Ride...'
                      : acceptedResult
                        ? 'Ride Accepted'
                        : 'Accept Ride (PUT /ride/accept-ride)'}
                  </button>

                  {acceptedResult && (
                    <div className="alert alert-success">
                      <div>
                        <strong>Ride Accepted &amp; Published:</strong>{' '}
                        <span className="mono">{acceptedResult._id}</span> is now{' '}
                        <code className="mono">{acceptedResult.status}</code>. Event{' '}
                        <code className="mono">ride-accepted</code> sent to RabbitMQ.
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
