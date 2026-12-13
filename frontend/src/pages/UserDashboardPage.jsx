import { useCallback, useState } from 'react';
import { Bell, LogOut, MapPin, Navigation, RefreshCw, StopCircle, User } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { uberApi } from '../services/uberApi';
import { AuthFormCard } from '../components/AuthFormCard';
import { StatusBadge } from '../components/StatusBadge';
import { useLongPoll } from '../hooks/useLongPoll';

export function UserDashboardPage() {
  const {
    userSession,
    setAuthenticatedUser,
    logoutUserSession,
    currentRide,
    setCurrentRide,
    acceptedRideNotification,
    setAcceptedRideNotification,
    notify,
  } = useApp();

  const [authBusy, setAuthBusy] = useState(false);
  const [profileBusy, setProfileBusy] = useState(false);
  const [rideBusy, setRideBusy] = useState(false);
  const [pickup, setPickup] = useState('Campus Main Gate');
  const [destination, setDestination] = useState('Central Railway Station');
  const [autoListen, setAutoListen] = useState(true);
  const [rideError, setRideError] = useState('');
  const [logoutNote, setLogoutNote] = useState('');

  const pollAcceptanceFn = useCallback(
    (signal) => uberApi.waitAcceptedRide(userSession.token, signal),
    [userSession.token]
  );
  const acceptancePoll = useLongPoll(pollAcceptanceFn);

  const handleRegister = async (payload) => {
    setAuthBusy(true);
    try {
      const res = await uberApi.registerUser(payload);
      setAuthenticatedUser(res.data.token, res.data.newUser);
      setLogoutNote('');
      notify('success', 'User registered and authenticated.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogin = async (payload) => {
    setAuthBusy(true);
    try {
      const res = await uberApi.loginUser(payload);
      setAuthenticatedUser(res.data.token, res.data.user);
      setLogoutNote('');
      notify('success', 'Signed in as User.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRefreshProfile = async () => {
    setProfileBusy(true);
    try {
      const res = await uberApi.getUserProfile(userSession.token);
      setAuthenticatedUser(userSession.token, res.data);
      notify('success', 'User profile refreshed from User Service.');
    } catch (err) {
      notify('error', err?.message || 'Failed to fetch user profile.');
    } finally {
      setProfileBusy(false);
    }
  };

  const handleLogout = async () => {
    acceptancePoll.stop();
    const result = await logoutUserSession();
    setLogoutNote(result.detail);
    notify(result.serverLogoutOk ? 'success' : 'warn', result.detail);
  };

  const startListeningForAcceptance = async () => {
    try {
      const res = await acceptancePoll.start();
      if (res && res.status === 200 && res.data) {
        setAcceptedRideNotification(res.data);
        setCurrentRide(res.data);
        notify('success', `Ride ${res.data._id} accepted! Received via RabbitMQ.`);
      }
    } catch (err) {
      notify('error', err?.message || 'Failed while listening for ride acceptance.');
    }
  };

  const handleCreateRide = async (e) => {
    e.preventDefault();
    setRideError('');
    if (!pickup.trim() || !destination.trim()) {
      setRideError('Both pickup and destination are required.');
      return;
    }
    setRideBusy(true);
    try {
      const res = await uberApi.createRide(userSession.token, {
        pickup: pickup.trim(),
        destination: destination.trim(),
      });
      setCurrentRide(res.data);
      setAcceptedRideNotification(null);
      notify('success', `Ride created (${res.data._id}) and published to RabbitMQ.`);
      if (autoListen) {
        startListeningForAcceptance();
      }
    } catch (err) {
      const msg = err?.message || 'Could not create ride.';
      setRideError(msg);
      notify('error', msg);
    } finally {
      setRideBusy(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">User Dashboard</h1>
          <p className="page-subtitle">
            Register or log in as a passenger, create ride requests via Ride Service, and listen for real-time
            <code className="mono"> ride-accepted </code> events delivered through RabbitMQ.
          </p>
        </div>
        {userSession.token && (
          <button type="button" className="btn btn-danger" onClick={handleLogout}>
            <LogOut size={16} />
            Logout User
          </button>
        )}
      </div>

      {logoutNote && (
        <div className="alert alert-warn" style={{ marginBottom: 18 }}>
          {logoutNote}
        </div>
      )}

      {!userSession.token ? (
        <div style={{ maxWidth: 520 }}>
          <AuthFormCard
            roleLabel="User"
            onRegister={handleRegister}
            onLogin={handleLogin}
            busy={authBusy}
          />
        </div>
      ) : (
        <div className="grid grid-2">
          {/* Profile Card */}
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">
                <User size={18} color="#93c5fd" />
                User Profile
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
            <div className="kv-list">
              <div className="kv-row">
                <span className="kv-label">User ID</span>
                <span className="kv-value mono">{userSession.profile?._id || '—'}</span>
              </div>
              <div className="kv-row">
                <span className="kv-label">Name</span>
                <span className="kv-value">{userSession.profile?.name || '—'}</span>
              </div>
              <div className="kv-row">
                <span className="kv-label">Email</span>
                <span className="kv-value">{userSession.profile?.email || '—'}</span>
              </div>
              <div className="kv-row">
                <span className="kv-label">Session Auth</span>
                <span className="kv-value">
                  <StatusBadge status="completed" label="Bearer JWT Active (sessionStorage)" />
                </span>
              </div>
            </div>
          </div>

          {/* Create Ride Form */}
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">
                <Navigation size={18} color="#6ee7b7" />
                Create Ride Request
              </h3>
              <span className="mono" style={{ fontSize: '0.76rem', color: '#94a3b8' }}>
                POST /ride/create-ride
              </span>
            </div>

            <form className="form-stack" onSubmit={handleCreateRide}>
              <div className="field">
                <label htmlFor="pickup-input">Pickup Location</label>
                <input
                  id="pickup-input"
                  className="input"
                  type="text"
                  value={pickup}
                  onChange={(e) => setPickup(e.target.value)}
                  placeholder="Enter pickup address"
                />
              </div>

              <div className="field">
                <label htmlFor="destination-input">Destination</label>
                <input
                  id="destination-input"
                  className="input"
                  type="text"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="Enter destination address"
                />
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem', color: '#cbd5e1' }}>
                <input
                  type="checkbox"
                  checked={autoListen}
                  onChange={(e) => setAutoListen(e.target.checked)}
                />
                Automatically start listening on <code className="mono">/user/accepted-ride</code> after creation
              </label>

              {rideError && <div className="alert alert-error">{rideError}</div>}

              <button type="submit" className="btn btn-success" disabled={rideBusy}>
                <MapPin size={16} />
                {rideBusy ? 'Creating Ride...' : 'Create Ride'}
              </button>
            </form>
          </div>

          {/* Active Ride State */}
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Current Ride Status</h3>
              <StatusBadge
                status={
                  currentRide?.status === 'accepted'
                    ? 'completed'
                    : currentRide?.status === 'requested'
                      ? 'in_progress'
                      : 'waiting'
                }
                label={currentRide?.status || 'No Ride Created'}
              />
            </div>
            {currentRide ? (
              <div className="kv-list">
                <div className="kv-row">
                  <span className="kv-label">Ride ID</span>
                  <span className="kv-value mono">{currentRide._id}</span>
                </div>
                <div className="kv-row">
                  <span className="kv-label">Pickup</span>
                  <span className="kv-value">{currentRide.pickup}</span>
                </div>
                <div className="kv-row">
                  <span className="kv-label">Destination</span>
                  <span className="kv-value">{currentRide.destination}</span>
                </div>
                <div className="kv-row">
                  <span className="kv-label">Status</span>
                  <span className="kv-value mono">{currentRide.status}</span>
                </div>
              </div>
            ) : (
              <p className="card-meta">Submit the Create Ride form to persist a new ride in MongoDB Atlas.</p>
            )}
          </div>

          {/* Listen for Acceptance */}
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">
                <Bell size={18} color="#93c5fd" />
                Ride Acceptance Listener
              </h3>
              <StatusBadge
                status={
                  acceptancePoll.isListening
                    ? 'listening'
                    : acceptedRideNotification
                      ? 'completed'
                      : acceptancePoll.error
                        ? 'failed'
                        : 'waiting'
                }
                label={
                  acceptancePoll.isListening
                    ? 'Listening (30s)'
                    : acceptedRideNotification
                      ? 'Accepted Received'
                      : 'Idle'
                }
              />
            </div>

            <p className="card-meta" style={{ marginTop: 0 }}>
              Long-polls <code className="mono">GET /user/accepted-ride</code> for RabbitMQ{' '}
              <code className="mono">ride-accepted</code> messages.
            </p>

            <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={startListeningForAcceptance}
                disabled={acceptancePoll.isListening}
              >
                <Bell size={15} />
                Listen for Acceptance
              </button>
              {acceptancePoll.isListening && (
                <button type="button" className="btn btn-danger" onClick={acceptancePoll.stop}>
                  <StopCircle size={15} />
                  Stop Listening
                </button>
              )}
            </div>

            <div className="alert alert-info" style={{ marginBottom: 12 }}>
              {acceptancePoll.statusMessage}
            </div>

            {acceptancePoll.error && (
              <div className="alert alert-error" style={{ marginBottom: 12 }}>
                {acceptancePoll.error}
              </div>
            )}

            {acceptedRideNotification && (
              <div className="alert alert-success">
                <div>
                  <strong>Ride Accepted Notification Received:</strong>
                  <div className="mono" style={{ fontSize: '0.8rem', marginTop: 4 }}>
                    Ride ID: {acceptedRideNotification._id} · Status: {acceptedRideNotification.status} · Route:{' '}
                    {acceptedRideNotification.pickup} → {acceptedRideNotification.destination}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
