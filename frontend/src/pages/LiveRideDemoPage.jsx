import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Play, RotateCcw, Zap } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { uberApi } from '../services/uberApi';
import { AuthFormCard } from '../components/AuthFormCard';
import { StatusBadge } from '../components/StatusBadge';

const INITIAL_STEPS = [
  { id: 1, title: 'User creates a ride', detail: 'POST /ride/create-ride via ALB → API Gateway → Ride Service', status: 'waiting' },
  { id: 2, title: 'Ride Service saves ride in MongoDB Atlas', detail: 'Ride persisted with status "requested"', status: 'waiting' },
  { id: 3, title: 'Ride Service publishes "new-ride"', detail: 'Event sent to Amazon MQ RabbitMQ over AMQPS (:5671)', status: 'waiting' },
  { id: 4, title: 'Captain Service receives "new-ride"', detail: 'GET /captain/new-ride consumes message from RabbitMQ', status: 'waiting' },
  { id: 5, title: 'Captain accepts the ride', detail: 'PUT /ride/accept-ride?rideId=<ID> updates MongoDB status to "accepted"', status: 'waiting' },
  { id: 6, title: 'Ride Service publishes "ride-accepted"', detail: 'Event sent to Amazon MQ RabbitMQ over AMQPS (:5671)', status: 'waiting' },
  { id: 7, title: 'User receives acceptance notification', detail: 'GET /user/accepted-ride consumes message from RabbitMQ', status: 'waiting' },
];

export function LiveRideDemoPage() {
  const {
    userSession,
    setAuthenticatedUser,
    captainSession,
    setAuthenticatedCaptain,
    setCurrentRide,
    setIncomingRide,
    setAcceptedRideNotification,
    notify,
  } = useApp();

  const [steps, setSteps] = useState(INITIAL_STEPS);
  const [pickup, setPickup] = useState('AWS Hackathon Booth A');
  const [destination, setDestination] = useState('Main Auditorium');
  const [authBusy, setAuthBusy] = useState(false);
  const [running, setRunning] = useState(false);
  const [demoError, setDemoError] = useState('');

  const [demoRide, setDemoRide] = useState(null);
  const [captainReceived, setCaptainReceived] = useState(null);
  const [acceptedRide, setAcceptedRide] = useState(null);
  const [userReceived, setUserReceived] = useState(null);

  const abortRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  const updateStep = (id, status, detailOverride) => {
    setSteps((prev) =>
      prev.map((s) => (s.id === id ? { ...s, status, detail: detailOverride || s.detail } : s))
    );
  };

  const resetDemo = () => {
    if (abortRef.current) abortRef.current.abort();
    setSteps(INITIAL_STEPS);
    setDemoError('');
    setDemoRide(null);
    setCaptainReceived(null);
    setAcceptedRide(null);
    setUserReceived(null);
    setRunning(false);
  };

  const handleUserRegister = async (payload) => {
    setAuthBusy(true);
    try {
      const res = await uberApi.registerUser(payload);
      setAuthenticatedUser(res.data.token, res.data.newUser);
      notify('success', 'User authenticated for Live Demo.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleUserLogin = async (payload) => {
    setAuthBusy(true);
    try {
      const res = await uberApi.loginUser(payload);
      setAuthenticatedUser(res.data.token, res.data.user);
      notify('success', 'User signed in for Live Demo.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleCaptainRegister = async (payload) => {
    setAuthBusy(true);
    try {
      const res = await uberApi.registerCaptain(payload);
      setAuthenticatedCaptain(res.data.token, res.data.newcaptain);
      notify('success', 'Captain authenticated for Live Demo.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleCaptainLogin = async (payload) => {
    setAuthBusy(true);
    try {
      const res = await uberApi.loginCaptain(payload);
      setAuthenticatedCaptain(res.data.token, res.data.captain);
      notify('success', 'Captain signed in for Live Demo.');
    } finally {
      setAuthBusy(false);
    }
  };

  const runLiveWorkflow = async () => {
    if (!userSession.token || !captainSession.token) {
      setDemoError('Both User and Captain must be signed in before starting the live workflow.');
      return;
    }
    if (!pickup.trim() || !destination.trim()) {
      setDemoError('Please provide both pickup and destination.');
      return;
    }

    resetDemo();
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);

    let activeStep = 1;
    try {
      // Open Captain RabbitMQ long-poll listener BEFORE creating ride
      updateStep(4, 'in_progress', 'Captain polling GET /captain/new-ride (waiting for RabbitMQ)...');
      const captainPollPromise = uberApi.waitNewRide(captainSession.token, controller.signal);

      // Give long-poll request a short moment to register on Captain service
      await new Promise((r) => setTimeout(r, 450));

      // Steps 1-3: Create Ride -> MongoDB -> RabbitMQ 'new-ride'
      activeStep = 1;
      updateStep(1, 'in_progress');
      updateStep(2, 'in_progress');
      updateStep(3, 'in_progress');

      const createdRes = await uberApi.createRide(userSession.token, {
        pickup: pickup.trim(),
        destination: destination.trim(),
      });
      if (!mountedRef.current) return;

      const created = createdRes.data;
      setDemoRide(created);
      setCurrentRide(created);
      updateStep(1, 'completed', `Ride created via Gateway & Ride Service (ID: ${created._id})`);
      updateStep(2, 'completed', `Saved in MongoDB Atlas (status: "${created.status}")`);
      updateStep(3, 'completed', 'Published event to Amazon MQ queue "new-ride"');

      // Step 4: Await Captain receiving event from RabbitMQ
      activeStep = 4;
      const capEventRes = await captainPollPromise;
      if (!mountedRef.current) return;
      if (capEventRes.status === 204 || !capEventRes.data) {
        throw new Error('Captain long-poll timed out (HTTP 204) before receiving "new-ride".');
      }
      setCaptainReceived(capEventRes.data);
      setIncomingRide(capEventRes.data);
      updateStep(4, 'completed', `Captain received ride ${capEventRes.data._id} from RabbitMQ`);

      // Open User RabbitMQ long-poll listener BEFORE Captain accepts ride
      activeStep = 7;
      updateStep(7, 'in_progress', 'User polling GET /user/accepted-ride (waiting for RabbitMQ)...');
      const userPollPromise = uberApi.waitAcceptedRide(userSession.token, controller.signal);
      await new Promise((r) => setTimeout(r, 450));

      // Steps 5-6: Captain accepts ride -> MongoDB -> RabbitMQ 'ride-accepted'
      activeStep = 5;
      updateStep(5, 'in_progress');
      updateStep(6, 'in_progress');

      const acceptedRes = await uberApi.acceptRide(captainSession.token, created._id);
      if (!mountedRef.current) return;

      const accepted = acceptedRes.data;
      setAcceptedRide(accepted);
      setCurrentRide(accepted);
      updateStep(5, 'completed', `Captain accepted ride ${accepted._id} (status: "${accepted.status}")`);
      updateStep(6, 'completed', 'Published event to Amazon MQ queue "ride-accepted"');

      // Step 7: Await User receiving acceptance event from RabbitMQ
      activeStep = 7;
      const userEventRes = await userPollPromise;
      if (!mountedRef.current) return;
      if (userEventRes.status === 204 || !userEventRes.data) {
        throw new Error('User long-poll timed out (HTTP 204) before receiving "ride-accepted".');
      }
      setUserReceived(userEventRes.data);
      setAcceptedRideNotification(userEventRes.data);
      updateStep(7, 'completed', `User received acceptance for ride ${userEventRes.data._id}`);

      notify('success', 'Complete 7-step live AWS microservices & RabbitMQ workflow succeeded!');
    } catch (err) {
      if (!mountedRef.current || err?.isAborted) return;
      const msg = err?.message || 'Workflow execution failed.';
      setDemoError(msg);
      updateStep(activeStep, 'failed', msg);
      notify('error', msg);
    } finally {
      if (mountedRef.current) {
        setRunning(false);
      }
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Live Ride Demo</h1>
          <p className="page-subtitle">
            Execute the real end-to-end ride workflow against AWS ECS Fargate, MongoDB Atlas, and Amazon MQ
            (RabbitMQ). Every timeline status updates strictly from live backend responses.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="btn btn-ghost" onClick={resetDemo}>
            <RotateCcw size={15} />
            Reset Timeline
          </button>
          <button
            type="button"
            className="btn btn-success"
            onClick={runLiveWorkflow}
            disabled={running || !userSession.token || !captainSession.token}
          >
            <Play size={16} />
            {running ? 'Executing Live Workflow...' : 'Run Live E2E Workflow'}
          </button>
        </div>
      </div>

      {/* Auth readiness row */}
      <div className="grid grid-2" style={{ marginBottom: 20 }}>
        {!userSession.token ? (
          <AuthFormCard
            roleLabel="User"
            onRegister={handleUserRegister}
            onLogin={handleUserLogin}
            busy={authBusy}
          />
        ) : (
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">User Ready</h3>
              <StatusBadge status="completed" label="Authenticated" />
            </div>
            <div className="kv-row">
              <span className="kv-label">Signed in as</span>
              <span className="kv-value">
                {userSession.profile?.name} ({userSession.profile?.email})
              </span>
            </div>
          </div>
        )}

        {!captainSession.token ? (
          <AuthFormCard
            roleLabel="Captain"
            onRegister={handleCaptainRegister}
            onLogin={handleCaptainLogin}
            busy={authBusy}
          />
        ) : (
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Captain Ready</h3>
              <StatusBadge status="completed" label="Authenticated" />
            </div>
            <div className="kv-row">
              <span className="kv-label">Signed in as</span>
              <span className="kv-value">
                {captainSession.profile?.name} ({captainSession.profile?.email})
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        {/* Left: 7-step timeline */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <Zap size={18} color="#6ee7b7" />
              Asynchronous RabbitMQ Workflow Timeline
            </h3>
          </div>

          <div className="timeline">
            {steps.map((step) => (
              <div key={step.id} className={`timeline-step ${step.status}`}>
                <div className="step-index">{step.status === 'completed' ? <CheckCircle2 size={16} /> : step.id}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                    <strong>{step.title}</strong>
                    <StatusBadge status={step.status} />
                  </div>
                  <div className="card-meta" style={{ marginTop: 4 }}>
                    {step.detail}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Parameters & Live Payloads */}
        <div className="form-stack">
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Demo Ride Parameters</h3>
            </div>
            <div className="form-stack">
              <div className="field">
                <label htmlFor="demo-pickup">Pickup</label>
                <input
                  id="demo-pickup"
                  className="input"
                  type="text"
                  value={pickup}
                  onChange={(e) => setPickup(e.target.value)}
                  disabled={running}
                />
              </div>
              <div className="field">
                <label htmlFor="demo-dest">Destination</label>
                <input
                  id="demo-dest"
                  className="input"
                  type="text"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  disabled={running}
                />
              </div>
              {demoError && <div className="alert alert-error">{demoError}</div>}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Observed Backend Events</h3>
            </div>
            <div className="kv-list">
              <div className="kv-row">
                <span className="kv-label">1. Created Ride (MongoDB)</span>
                <span className="kv-value mono">
                  {demoRide ? `${demoRide._id} (${demoRide.status})` : 'Waiting'}
                </span>
              </div>
              <div className="kv-row">
                <span className="kv-label">2. RabbitMQ → Captain (`new-ride`)</span>
                <span className="kv-value mono">
                  {captainReceived ? `${captainReceived._id} (${captainReceived.pickup})` : 'Waiting'}
                </span>
              </div>
              <div className="kv-row">
                <span className="kv-label">3. Accepted Ride (Ride Service)</span>
                <span className="kv-value mono">
                  {acceptedRide ? `${acceptedRide._id} (${acceptedRide.status})` : 'Waiting'}
                </span>
              </div>
              <div className="kv-row">
                <span className="kv-label">4. RabbitMQ → User (`ride-accepted`)</span>
                <span className="kv-value mono">
                  {userReceived ? `${userReceived._id} (${userReceived.status})` : 'Waiting'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
