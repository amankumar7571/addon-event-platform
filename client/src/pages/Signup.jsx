import { useState } from 'react';
import { authApi, ApiError } from '../lib/api.js';
import { orgSession } from '../lib/session.js';

export default function Signup() {
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirm: '', description: '' });
  const [logo, setLogo] = useState(null);
  const [logoPreview, setLogoPreview] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function set(k, v) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  function onLogo(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogo(file);
    setLogoPreview(URL.createObjectURL(file));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.name.trim() || !form.email.trim() || !form.phone.trim() || !form.password) {
      setError('Name, email, phone and password are all required.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (form.password !== form.confirm) {
      setError('Passwords do not match.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('name', form.name.trim());
      fd.append('email', form.email.trim());
      fd.append('phone', form.phone.trim());
      fd.append('password', form.password);
      if (form.description.trim()) fd.append('description', form.description.trim());
      if (logo) fd.append('logo', logo);
      const res = await authApi.register(fd);
      orgSession.save(res.token, res.org);
      window.location.hash = '#/dashboard';
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sign up failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="container">
      <div className="auth-wrap" style={{ maxWidth: 560 }}>
        <div className="card">
          <div className="eyebrow">Organiser sign up</div>
          <h1 style={{ fontSize: 28 }}>Create your organiser account</h1>
          <p className="card-sub">Publish events, build landing pages and track registrations — free.</p>
          <form onSubmit={handleSubmit} style={{ marginTop: 20 }}>
            <div className="field">
              <label htmlFor="su-name">Organisation name *</label>
              <input id="su-name" type="text" value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Demo Events Org" />
            </div>
            <div className="field-row two">
              <div className="field">
                <label htmlFor="su-email">Email *</label>
                <input id="su-email" type="email" autoComplete="email" value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="you@example.com" />
              </div>
              <div className="field">
                <label htmlFor="su-phone">Phone *</label>
                <input id="su-phone" type="tel" autoComplete="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="+91 98765 43210" />
              </div>
            </div>
            <div className="field-row two">
              <div className="field">
                <label htmlFor="su-pass">Password *</label>
                <input id="su-pass" type="password" autoComplete="new-password" value={form.password} onChange={(e) => set('password', e.target.value)} placeholder="At least 8 characters" />
              </div>
              <div className="field">
                <label htmlFor="su-confirm">Confirm password *</label>
                <input id="su-confirm" type="password" autoComplete="new-password" value={form.confirm} onChange={(e) => set('confirm', e.target.value)} placeholder="Repeat password" />
              </div>
            </div>
            <div className="field">
              <label htmlFor="su-desc">About your organisation</label>
              <textarea id="su-desc" value={form.description} onChange={(e) => set('description', e.target.value)} placeholder="A line or two about what you organise." />
            </div>
            <div className="field">
              <label htmlFor="su-logo">Logo (optional)</label>
              <input id="su-logo" type="file" accept="image/*" onChange={onLogo} />
              {logoPreview && (
                <div className="file-preview">
                  <img src={logoPreview} alt="Logo preview" />
                  <span>{logo?.name}</span>
                  <button type="button" className="btn btn-sm" onClick={() => { setLogo(null); setLogoPreview(''); }}>Remove</button>
                </div>
              )}
            </div>
            {error && <div className="alert alert-error">{error}</div>}
            <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
              {busy ? 'Creating account…' : 'Create account'}
            </button>
          </form>
          <p style={{ marginTop: 16, fontSize: 14 }}>
            Already have an account? <a href="#/login">Sign in</a> · <a href="#/">Back to events</a>
          </p>
        </div>
      </div>
    </div>
  );
}
