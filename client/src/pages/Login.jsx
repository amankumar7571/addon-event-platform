import { useState } from 'react';
import { authApi, ApiError } from '../lib/api.js';
import { orgSession } from '../lib/session.js';

export default function Login() {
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
      const res = await authApi.login(email.trim(), password);
      orgSession.save(res.token, res.org);
      window.location.hash = '#/dashboard';
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sign in failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  function fillDemo() {
    setEmail('test@evently.demo');
    setPassword('Test@1234');
  }

  return (
    <div className="container">
      <div className="auth-wrap">
        <div className="card">
          <div className="eyebrow">Organiser sign in</div>
          <h1 style={{ fontSize: 28 }}>Welcome back</h1>
          <p className="card-sub">Sign in to manage your events and registrations.</p>
          <form onSubmit={handleSubmit} style={{ marginTop: 20 }}>
            <div className="field">
              <label htmlFor="login-email">Email</label>
              <input id="login-email" type="email" autoComplete="email" value={email}
                onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            </div>
            <div className="field">
              <label htmlFor="login-password">Password</label>
              <input id="login-password" type="password" autoComplete="current-password" value={password}
                onChange={(e) => setPassword(e.target.value)} placeholder="Your password" />
            </div>
            {error && <div className="alert alert-error">{error}</div>}
            <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
          <div className="demo-hint">
            <strong>Demo account:</strong> <code>test@evently.demo</code> / <code>Test@1234</code>{' '}
            <button type="button" className="btn btn-sm" style={{ marginLeft: 6 }} onClick={fillDemo}>
              Fill demo credentials
            </button>
          </div>
          <p style={{ marginTop: 16, fontSize: 14 }}>
            New organiser? <a href="#/signup">Create an account</a> · <a href="#/">Back to events</a>
          </p>
        </div>
      </div>
    </div>
  );
}
