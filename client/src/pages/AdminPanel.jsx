import { useEffect, useState } from 'react';
import { adminApi, ApiError } from '../lib/api.js';
import { adminSession } from '../lib/session.js';
import { fmtDate } from '../lib/utils.js';
import { Loading, EmptyState, StatusBadge } from '../components/ui.jsx';

export default function AdminPanel() {
  const token = adminSession.token;
  const [stats, setStats] = useState(null);
  const [orgs, setOrgs] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    Promise.all([adminApi.stats(token), adminApi.listOrgs(token), adminApi.listEvents(token)])
      .then(([s, o, e]) => {
        setStats(s.stats);
        setOrgs(o.orgs || []);
        setEvents(e.events || []);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load the admin panel.'))
      .finally(() => setLoading(false));
  }, [token]);

  function flash(msg) {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3000);
  }

  async function toggleOrg(org) {
    setBusyId('org-' + org._id);
    setError('');
    try {
      const fn = org.isActive ? adminApi.deactivateOrg : adminApi.activateOrg;
      const res = await fn(token, org._id);
      setOrgs((list) => list.map((o) => (o._id === org._id ? { ...o, isActive: res.org.isActive } : o)));
      flash(`${res.org.name} ${res.org.isActive ? 'activated' : 'deactivated'}.`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  }

  async function toggleEvent(ev) {
    setBusyId('ev-' + ev._id);
    setError('');
    try {
      // Takedown is for published events; restore brings a taken-down one back.
      const fn = ev.status === 'published' ? adminApi.takedownEvent : adminApi.restoreEvent;
      const res = await fn(token, ev._id);
      setEvents((list) => list.map((x) => (x._id === ev._id ? { ...x, status: res.event.status } : x)));
      flash(`“${res.event.name}” is now ${res.event.status}.`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  }

  if (loading) return <div className="container"><Loading label="Loading admin panel…" /></div>;

  return (
    <div className="container-wide page">
      <div className="page-head" style={{ display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div>
          <div className="eyebrow">Platform admin</div>
          <h1>Admin panel</h1>
          <p className="lede">Platform-wide stats, organisers and events.</p>
        </div>
        <a className="btn" href="#/">View public site</a>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(5, 1fr)' }}>
        <div className="stat-card"><div className="stat-num">{stats?.totalOrgs ?? 0}</div><div className="stat-label">Organisations</div></div>
        <div className="stat-card"><div className="stat-num">{stats?.activeOrgs ?? 0}</div><div className="stat-label">Active orgs</div></div>
        <div className="stat-card"><div className="stat-num">{stats?.totalEvents ?? 0}</div><div className="stat-label">Total events</div></div>
        <div className="stat-card"><div className="stat-num">{stats?.publishedEvents ?? 0}</div><div className="stat-label">Published events</div></div>
        <div className="stat-card"><div className="stat-num">{stats?.totalRegistrations ?? 0}</div><div className="stat-label">Registrations</div></div>
      </div>

      <div className="section-head"><h2>Organisations</h2></div>
      {orgs.length === 0 ? (
        <div className="card"><EmptyState icon="🏢" title="No organisations yet" text="Organiser accounts will appear here once they sign up." /></div>
      ) : (
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>Organisation</th><th>Contact</th><th>Events</th><th>Registrations</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {orgs.map((o) => (
                <tr key={o._id}>
                  <td>
                    <span className="row-title">{o.name}</span>
                    <div className="card-sub">Joined {fmtDate(o.createdAt)}</div>
                  </td>
                  <td>{o.email}<div className="card-sub">{o.phone || ''}</div></td>
                  <td>{o.eventsCount ?? 0}</td>
                  <td>{o.registrationsCount ?? 0}</td>
                  <td>{o.isActive ? <span className="badge badge-published">Active</span> : <span className="badge badge-cancelled">Deactivated</span>}</td>
                  <td>
                    <button type="button" className="btn btn-sm" disabled={busyId === 'org-' + o._id} onClick={() => toggleOrg(o)}>
                      {o.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="section-head"><h2>Events</h2></div>
      {events.length === 0 ? (
        <div className="card"><EmptyState icon="📅" title="No events yet" text="Events will appear here once organisers create them." /></div>
      ) : (
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>Event</th><th>Organiser</th><th>Date</th><th>Status</th><th>Registrations</th><th></th></tr></thead>
            <tbody>
              {events.map((ev) => (
                <tr key={ev._id}>
                  <td>
                    <a className="row-title" href={`#/event/${ev.slug}`} target="_blank" rel="noreferrer">{ev.name}</a>
                    <div className="card-sub">{ev.venue || ev.mode}</div>
                  </td>
                  <td>{ev.org?.name || '—'}<div className="card-sub">{ev.org?.email || ''}</div></td>
                  <td>{fmtDate(ev.date)}</td>
                  <td><StatusBadge status={ev.status} /></td>
                  <td>{ev.registrationsCount ?? 0}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {ev.status === 'published' ? (
                      <button type="button" className="btn btn-sm btn-danger" disabled={busyId === 'ev-' + ev._id} onClick={() => toggleEvent(ev)}>
                        Takedown
                      </button>
                    ) : (
                      <button type="button" className="btn btn-sm" disabled={busyId === 'ev-' + ev._id} onClick={() => toggleEvent(ev)}>
                        Restore
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="hint" style={{ marginTop: 16 }}>Signed in as {adminSession.admin?.email || 'admin'}</p>
    </div>
  );
}
