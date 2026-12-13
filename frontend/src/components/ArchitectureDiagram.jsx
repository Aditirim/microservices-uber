import { ArrowRight, Cloud, Database, Globe, Layers, Server, Users } from 'lucide-react';

export function ArchitectureDiagram() {
  return (
    <div className="card">
      <div className="card-header">
        <h3 className="card-title">
          <Layers size={18} />
          AWS ECS Fargate Microservices Architecture
        </h3>
        <span className="badge badge-blue">Cloud Map Private DNS: uber.local</span>
      </div>

      <div className="arch-flow">
        <div className="arch-node">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
            <Users size={16} color="#93c5fd" /> User / Captain
          </div>
          <span className="card-meta">React SPA on Amazon S3 Static Website</span>
          <span className="mono" style={{ fontSize: '0.75rem', color: '#6ee7b7' }}>
            Bearer JWT (sessionStorage)
          </span>
        </div>

        <div className="arch-arrow">
          <ArrowRight size={20} />
        </div>

        <div className="arch-node">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
            <Globe size={16} color="#93c5fd" /> Public ALB
          </div>
          <span className="card-meta">Single internet entry point (:80)</span>
          <span className="mono" style={{ fontSize: '0.75rem', color: '#cbd5e1' }}>
            Target: Gateway (:3000)
          </span>
        </div>

        <div className="arch-arrow">
          <ArrowRight size={20} />
        </div>

        <div className="arch-node">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
            <Server size={16} color="#93c5fd" /> API Gateway
          </div>
          <span className="card-meta">Express HTTP Proxy + CORS</span>
          <span className="mono" style={{ fontSize: '0.75rem', color: '#cbd5e1' }}>
            /user, /captain, /ride
          </span>
        </div>

        <div className="arch-arrow">
          <ArrowRight size={20} />
        </div>

        <div className="arch-node">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
            <Cloud size={16} color="#6ee7b7" /> 3 Backend Services
          </div>
          <span className="card-meta">Independent ECS Fargate Tasks</span>
          <span className="mono" style={{ fontSize: '0.74rem', color: '#cbd5e1' }}>
            user:3001 · captain:3002 · ride:3003
          </span>
        </div>

        <div className="arch-arrow">
          <ArrowRight size={20} />
        </div>

        <div className="arch-node">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
            <Database size={16} color="#fcd34d" /> Broker &amp; DB
          </div>
          <span className="card-meta">Private Amazon MQ (AMQPS :5671)</span>
          <span className="card-meta">MongoDB Atlas (mongodb+srv)</span>
        </div>
      </div>
    </div>
  );
}
