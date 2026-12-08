import { useEffect, useState } from 'react';
import { orgApi, ApiError } from '../lib/api.js';
import { orgSession } from '../lib/session.js';
import { fmtDate, fmtDateTime } from '../lib/utils.js';
import { Loading, EmptyState, StatusBadge } from '../components/ui.jsx';

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const org = orgSession.org;

  useEffect(() => {
    orgApi
      .dashboard(orgSession.token)
      .then(setData)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load the dashboard.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="container"><Loading label="Loading your dashboard…" /></div>;
  if (error) {
    return (
      <div className="container page">
        <div className="alert alert-error">{error}</div>
        <button className="btn" onClick={() => window.location.reload()}>Retry</button>
      </div>
    );
  }

  const stats = data.stats || {};
  const upcoming = data.upcoming || [];
  const past = data.past || [];
  const recent = data.recentRegistrations || [];

  return (
    <div className="container-wide page">
      <div className="page-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <div className="eyebrow">Organiser dashboard</div>
          <h1>{org?.name ? `Hello, ${org.name}` : 'Your events'}</h1>
          <p className="lede">Everything happening with your events, in one place.</p>
        </div>
        <a className="btn btn-primary" href="#/events/new">+ Create event</a>
      </div>

      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-num">{stats.totalEvents ?? 0}</div>
          <div className="stat-label">Total events</div>
        </div>
        <div className="stat-card">
          <div className="stat-num">{stats.activeEvents ?? 0}</div>
          <div className="stat-label">Active (published) events</div>
        </div>
        <div className="stat-card">
          <div className="stat-num">{stats.totalRegistrations ?? 0}</div>
          <div className="stat-label">Total registrations</div>
        </div>
      </div>

      <div className="section-head">
        <h2>Upcoming events</h2>
        <a href="#/events/new">Create a new event →</a>
      </div>
      {upcoming.length === 0 ? (
        <div className="card">
          <EmptyState icon="📅" title="No upcoming events" text="Create your first event and it will show up here." action={<a className="btn btn-primary" href="#/events/new">Create event</a>} />
        </div>
      ) : (
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr><th>Event</th><th>Date</th><th>Status</th><th>Registrations</th><th></th></tr>
            </thead>
            <tbody>
              {upcoming.map((ev) => (
                <tr key={ev._id}>
                  <td>
                    <a className="row-title" href={`#/events/${ev._id}/manage`}>{ev.name}</a>
                    <div className="card-sub">{ev.venue || ev.mode}</div>
                  </td>
                  <td>{fmtDate(ev.date)}{ev.startTime ? ` · ${ev.startTime}` : ''}</td>
                  <td><StatusBadge status={ev.status} /></td>
                  <td>{ev.registrationsCount ?? ev.soldCount ?? 0}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <a className="btn btn-sm" href={`#/events/${ev._id}/edit`}>Edit</a>{' '}
                    <a className="btn btn-sm" href={`#/events/${ev._id}/manage`}>Manage</a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {past.length > 0 && (
        <>
          <div className="section-head"><h2>Past events</h2></div>
          <div className="card">
            {past.map((ev) => (
              <div className="list-row" key={ev._id}>
                <div className="grow">
                  <a className="row-title" href={`#/events/${ev._id}/manage`}>{ev.name}</a>
                  <div className="card-sub">{fmtDate(ev.date)} · {ev.venue || ev.mode}</div>
                </div>
                <StatusBadge status={ev.status} />
                <span className="card-sub">{ev.registrationsCount ?? ev.soldCount ?? 0} registered</span>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="section-head"><h2>Recent registrations</h2></div>
      {recent.length === 0 ? (
        <div className="card"><p className="card-sub" style={{ margin: 0 }}>No registrations yet. Share your event&rsquo;s public link to start collecting sign-ups.</p></div>
      ) : (
        <div className="card">
          {recent.map((r) => (
            <div className="list-row" key={r._id || r.registrationId}>
              <div className="grow">
                <strong>{r.name}</strong> <span className="card-sub">· {r.email}</span>
                <div className="card-sub">
                  {r.event?.name || 'Event'} · {r.ticketCategory || ''} × {r.quantity || 1}
                  {r.checkedInAt ? ' · ✓ Checked in' : ''}
                </div>
              </div>
              <span className="card-sub">{fmtDateTime(r.createdAt)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
