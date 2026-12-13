import { NavLink } from 'react-router-dom';
import { Activity, Car, LayoutDashboard, PlayCircle, ShieldCheck, User } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { StatusBadge } from './StatusBadge';

export function Navbar() {
  const { gatewayHealth, checkHealth } = useApp();

  const navItems = [
    { to: '/', label: 'Overview', icon: LayoutDashboard },
    { to: '/user', label: 'User Dashboard', icon: User },
    { to: '/captain', label: 'Captain Dashboard', icon: Car },
    { to: '/demo', label: 'Live Ride Demo', icon: PlayCircle },
    { to: '/monitor', label: 'API Monitor', icon: Activity },
  ];

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <NavLink to="/" className="brand">
          <div className="brand-icon">
            <ShieldCheck size={19} />
          </div>
          <div>
            Uber Microservices
            <span className="brand-sub">AWS ECS Fargate Demo</span>
          </div>
        </NavLink>

        <nav className="nav-links" aria-label="Main navigation">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            >
              <Icon size={16} />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="nav-right">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={checkHealth}
            title="Re-check GET /health on Gateway"
          >
            <StatusBadge
              status={gatewayHealth.state}
              label={
                gatewayHealth.state === 'online'
                  ? 'ALB Gateway: Healthy'
                  : gatewayHealth.state === 'checking'
                    ? 'Checking ALB...'
                    : 'ALB Gateway: Offline'
              }
            />
          </button>
        </div>
      </div>
    </header>
  );
}
