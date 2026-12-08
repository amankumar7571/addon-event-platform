import { useState } from 'react';
import { adminApi, ApiError } from '../lib/api.js';
import { adminSession } from '../lib/session.js';

export default function AdminLogin() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('Email and password are both required.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const res = await adminApi.login(email.trim(), password);
      adminSession.save(res.token, res.admin);
      window.location.hash = '#/admin';
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Admin sign in failed.');
    } finally {
      setBusy(false);
    }
  }

  function fillDemo() {
    setEmail('admin@evently.demo');
    setPassword('Admin@1234');
  }

  return (
    <div className="container">
      <div className="auth-wrap">
        <div className="card">
          <div className="eyebrow">Platform admin</div>
          <h1 style={{ fontSize: 28 }}>Admin sign in</h1>
          <p className="card-sub">This area is for Evently platform administrators only — organiser accounts cannot sign in here.</p>
          <form onSubmit={handleSubmit} style={{ marginTop: 20 }}>
            <div className="field">
              <label htmlFor="admin-email">Email</label>
              <input id="admin-email" type="email" autoComplete="email" value={email}
                onChange={(e) => setEmail(e.target.value)} placeholder="admin@evently.demo" />
            </div>
            <div className="field">
              <label htmlFor="admin-password">Password</label>
              <input id="admin-password" type="password" autoComplete="current-password" value={password}
                onChange={(e) => setPassword(e.target.value)} placeholder="Your password" />
            </div>
            {error && <div className="alert alert-error">{error}</div>}
            <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
              {busy ? 'Signing in…' : 'Sign in as admin'}
            </button>
          </form>
          <div className="demo-hint">
            <strong>Demo admin:</strong> <code>admin@evently.demo</code> / <code>Admin@1234</code>{' '}
            <button type="button" className="btn btn-sm" style={{ marginLeft: 6 }} onClick={fillDemo}>
              Fill demo credentials
            </button>
          </div>
          <p style={{ marginTop: 16, fontSize: 14 }}>
            Organiser? <a href="#/login">Sign in here</a> · <a href="#/">Back to events</a>
          </p>
        </div>
      </div>
    </div>
  );
}
