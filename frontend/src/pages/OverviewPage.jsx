import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowUpRight,
  Car,
  CheckCircle2,
  Cloud,
  Database,
  PlayCircle,
  RefreshCw,
  Server,
  User,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ArchitectureDiagram } from '../components/ArchitectureDiagram';
import { StatusBadge } from '../components/StatusBadge';

export function OverviewPage() {
  const {
    apiBaseUrl,
    gatewayHealth,
    checkHealth,
    observedServices,
    userSession,
    captainSession,
    currentRide,
  } = useApp();

  const infraCards = [
    {
      name: 'API Gateway',
      port: 'Port 3000',
      icon: Server,
      status: gatewayHealth.state,
      detail:
        gatewayHealth.state === 'online'
          ? 'Directly verified via GET /health returning {"status":"ok"}.'
          : gatewayHealth.error || 'Checking public ALB /health endpoint.',
    },
    {
      name: 'User Service',
      port: 'Port 3001 (Internal)',
      icon: User,
      status: observedServices.user ? 'active' : 'unverified',
      detail: observedServices.user
        ? 'Observed responding via Gateway /user/* in this session.'
        : 'Not directly queried by /health. Status updates after a /user/* call succeeds.',
    },
    {
      name: 'Captain Service',
      port: 'Port 3002 (Internal)',
      icon: Car,
      status: observedServices.captain ? 'active' : 'unverified',
      detail: observedServices.captain
        ? 'Observed responding via Gateway /captain/* in this session.'
        : 'Not directly queried by /health. Status updates after a /captain/* call succeeds.',
    },
    {
      name: 'Ride Service',
      port: 'Port 3003 (Internal)',
      icon: PlayCircle,
      status: observedServices.ride ? 'active' : 'unverified',
      detail: observedServices.ride
        ? 'Observed responding via Gateway /ride/* in this session.'
        : 'Not directly queried by /health. Status updates after a /ride/* call succeeds.',
    },
    {
      name: 'Amazon MQ (RabbitMQ)',
      port: 'AMQPS :5671 (Private)',
      icon: Cloud,
      status: observedServices.rabbitmq ? 'active' : 'unverified',
      detail: observedServices.rabbitmq
        ? 'Observed via successful ride event publish/consume in this session.'
        : 'Backend broker is private in VPC; not directly queried from browser.',
    },
    {
      name: 'MongoDB Atlas',
      port: 'mongodb+srv (TLS)',
      icon: Database,
      status: observedServices.mongodb ? 'active' : 'unverified',
      detail: observedServices.mongodb
        ? 'Observed via successful persistence operation in this session.'
        : 'Managed external database; not directly queried from browser.',
    },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Uber Microservices — AWS Demo</h1>
          <p className="page-subtitle">
            Four independent Amazon ECS Fargate microservices communicating asynchronously over Amazon MQ
            (RabbitMQ) and persisting state in MongoDB Atlas behind an Application Load Balancer.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={checkHealth}
            disabled={gatewayHealth.state === 'checking'}
          >
            <RefreshCw size={15} className={gatewayHealth.state === 'checking' ? 'spin' : ''} />
            Verify Gateway Health
          </button>
          <Link to="/demo" className="btn btn-primary">
            <PlayCircle size={16} />
            Open Live Ride Demo
          </Link>
        </div>
      </div>

      {/* Top deployment & session summary */}
      <div className="grid grid-4" style={{ marginBottom: 22 }}>
        <div className="card">
          <div className="card-meta">AWS Deployment Endpoint</div>
          <div style={{ marginTop: 8, fontWeight: 600, fontSize: '0.84rem', wordBreak: 'break-all' }} className="mono">
            {apiBaseUrl || 'Not configured'}
          </div>
          <div style={{ marginTop: 10 }}>
            <StatusBadge
              status={gatewayHealth.state}
              label={gatewayHealth.state === 'online' ? 'GET /health: 200 OK' : undefined}
            />
          </div>
        </div>

        <div className="card">
          <div className="card-meta">User Session</div>
          <div style={{ marginTop: 8, fontWeight: 600 }}>
            {userSession.token ? userSession.profile?.name || 'Authenticated User' : 'Not Signed In'}
          </div>
          <div style={{ marginTop: 10 }}>
            <StatusBadge
              status={userSession.token ? 'completed' : 'waiting'}
              label={userSession.token ? 'Bearer Token Active' : 'No Active Session'}
            />
          </div>
        </div>

        <div className="card">
          <div className="card-meta">Captain Session</div>
          <div style={{ marginTop: 8, fontWeight: 600 }}>
            {captainSession.token ? captainSession.profile?.name || 'Authenticated Captain' : 'Not Signed In'}
          </div>
          <div style={{ marginTop: 10 }}>
            <StatusBadge
              status={captainSession.token ? 'completed' : 'waiting'}
              label={
                captainSession.token
                  ? captainSession.profile?.isAvailable
                    ? 'Available for Rides'
                    : 'Signed In (Offline)'
                  : 'No Active Session'
              }
            />
          </div>
        </div>

        <div className="card">
          <div className="card-meta">Current Ride State</div>
          <div style={{ marginTop: 8, fontWeight: 600 }} className="mono">
            {currentRide?._id ? `${currentRide._id.slice(0, 12)}...` : 'No ride in session'}
          </div>
          <div style={{ marginTop: 10 }}>
            <StatusBadge
              status={
                currentRide?.status === 'accepted'
                  ? 'completed'
                  : currentRide?.status === 'requested'
                    ? 'in_progress'
                    : 'waiting'
              }
              label={currentRide?.status ? `Status: ${currentRide.status}` : 'Idle'}
            />
          </div>
        </div>
      </div>

      {/* Honest health notice */}
      <div className="alert alert-info" style={{ marginBottom: 20 }}>
        <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>Honest Health Reporting:</strong> Only the public API Gateway exposes{' '}
          <code className="mono">GET /health</code> through the ALB. Internal ECS services, Amazon MQ, and MongoDB
          Atlas are not directly queried by <code className="mono">/health</code> and transition to{' '}
          <strong>Observed Active</strong> only after real API calls succeed during this session.
        </div>
      </div>

      {/* 6 Infrastructure / Service cards */}
      <h2 className="section-title">Microservices &amp; Infrastructure Components</h2>
      <div className="grid grid-3" style={{ marginBottom: 24 }}>
        {infraCards.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.name} className="card">
              <div className="card-header">
                <div className="card-title">
                  <Icon size={18} color="#93c5fd" />
                  {item.name}
                </div>
                <StatusBadge status={item.status} />
              </div>
              <div className="mono" style={{ fontSize: '0.78rem', color: '#94a3b8', marginBottom: 8 }}>
                {item.port}
              </div>
              <p className="card-meta" style={{ margin: 0 }}>
                {item.detail}
              </p>
            </div>
          );
        })}
      </div>

      <ArchitectureDiagram />

      {/* Quick navigation */}
      <h2 className="section-title">Quick Navigation</h2>
      <div className="grid grid-4">
        <Link to="/user" className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontWeight: 600 }}>User Dashboard</div>
            <div className="card-meta">Register, create rides, listen</div>
          </div>
          <ArrowUpRight size={18} color="#93c5fd" />
        </Link>
        <Link to="/captain" className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontWeight: 600 }}>Captain Dashboard</div>
            <div className="card-meta">Availability, new-ride poll, accept</div>
          </div>
          <ArrowUpRight size={18} color="#93c5fd" />
        </Link>
        <Link to="/demo" className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontWeight: 600 }}>Live Ride Demo</div>
            <div className="card-meta">7-step RabbitMQ visual flow</div>
          </div>
          <ArrowUpRight size={18} color="#6ee7b7" />
        </Link>
        <Link to="/monitor" className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontWeight: 600 }}>API Activity Monitor</div>
            <div className="card-meta">Inspect live request metrics</div>
          </div>
          <ArrowUpRight size={18} color="#93c5fd" />
        </Link>
      </div>
    </div>
  );
}
