import { useState } from 'react';
import { LogIn, UserPlus } from 'lucide-react';

export function AuthFormCard({ roleLabel, onRegister, onLogin, busy }) {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState('');

  const fillDemoAccount = () => {
    const suffix = Date.now().toString().slice(-6);
    const prefix = roleLabel.toLowerCase();
    setMode('register');
    setName(`Demo ${roleLabel} ${suffix}`);
    setEmail(`${prefix}_${suffix}@example.com`);
    setPassword('DemoPass123!');
    setLocalError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLocalError('');

    if (!email.trim() || !password.trim() || (mode === 'register' && !name.trim())) {
      setLocalError('Please complete all required fields.');
      return;
    }

    try {
      if (mode === 'register') {
        await onRegister({ name: name.trim(), email: email.trim(), password });
      } else {
        await onLogin({ email: email.trim(), password });
      }
      setPassword('');
    } catch (err) {
      setLocalError(err?.message || 'Authentication failed.');
    }
  };

  return (
    <div className="card">
      <div className="card-header">
        <h3 className="card-title">
          {mode === 'login' ? <LogIn size={18} /> : <UserPlus size={18} />}
          {roleLabel} Authentication
        </h3>
        <button type="button" className="btn btn-ghost btn-sm" onClick={fillDemoAccount} disabled={busy}>
          Fill Unique Demo Account
        </button>
      </div>

      <div style={{ marginBottom: 16 }}>
        <div className="tabs">
          <button
            type="button"
            className={`tab-btn ${mode === 'login' ? 'active' : ''}`}
            onClick={() => {
              setMode('login');
              setLocalError('');
            }}
          >
            Login
          </button>
          <button
            type="button"
            className={`tab-btn ${mode === 'register' ? 'active' : ''}`}
            onClick={() => {
              setMode('register');
              setLocalError('');
            }}
          >
            Register
          </button>
        </div>
      </div>

      <form className="form-stack" onSubmit={handleSubmit}>
        {mode === 'register' && (
          <div className="field">
            <label htmlFor={`${roleLabel}-name`}>Full Name</label>
            <input
              id={`${roleLabel}-name`}
              className="input"
              type="text"
              placeholder={`e.g. Demo ${roleLabel}`}
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
            />
          </div>
        )}

        <div className="field">
          <label htmlFor={`${roleLabel}-email`}>Email</label>
          <input
            id={`${roleLabel}-email`}
            className="input"
            type="email"
            placeholder={`${roleLabel.toLowerCase()}@example.com`}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
          />
        </div>

        <div className="field">
          <label htmlFor={`${roleLabel}-password`}>Password</label>
          <input
            id={`${roleLabel}-password`}
            className="input"
            type="password"
            placeholder="Enter password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          />
        </div>

        {localError && <div className="alert alert-error">{localError}</div>}

        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Submitting...' : mode === 'register' ? `Register ${roleLabel}` : `Sign In as ${roleLabel}`}
        </button>
      </form>
    </div>
  );
}
