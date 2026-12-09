import { useCallback, useEffect, useRef, useState } from 'react';
import { orgApi, ApiError } from '../lib/api.js';
import { orgSession } from '../lib/session.js';
import { fmtDate, fmtDateTime } from '../lib/utils.js';
import { Loading, EmptyState, StatusBadge, ConfirmDialog } from '../components/ui.jsx';
import Chart from '../components/Chart.jsx';

export default function EventManage({ eventId }) {
  const token = orgSession.token;
  const [event, setEvent] = useState(null);
  const [tickets, setTickets] = useState([]);
  const [stats, setStats] = useState(null);
  const [regs, setRegs] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [availability, setAvailability] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [confirm, setConfirm] = useState(null); // {type, reg?, label}
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [date, setDate] = useState('');
  const [exporting, setExporting] = useState(false);
  // Request sequencing: with a slow backend, several loads can be in flight
  // at once (one per keystroke while typing a search). Only the newest
  // response may update the list — a stale broad response must never
  // overwrite a newer narrow one.
  const reqSeq = useRef(0);

  const load = useCallback(async () => {
    const mySeq = ++reqSeq.current;
    setError('');
    try {
      const [ev, st, rg] = await Promise.all([
        orgApi.getEvent(token, eventId),
        orgApi.eventStats(token, eventId),
        orgApi.listRegistrations(token, eventId, { q, category, status, date, page, limit: 20 }),
      ]);
      if (mySeq !== reqSeq.current) return; // a newer load started — ignore this stale response
      setEvent(ev.event);
      setTickets(ev.tickets || []);
      setAvailability(ev.availability);
      setStats(st);
      setRegs(rg.registrations || []);
      setTotal(rg.total || 0);
      setPage(rg.page || 1);
      setPages(rg.pages || 1);
    } catch (e) {
      if (mySeq !== reqSeq.current) return;
      setError(e instanceof ApiError ? e.message : 'Could not load this event.');
    } finally {
      if (mySeq === reqSeq.current) setLoading(false);
    }
  }, [token, eventId, q, category, status, date, page]);

  useEffect(() => {
    // Debounce: typing a search fires one load per keystroke otherwise.
    // 300 ms is invisible next to the backend latency and collapses a
    // burst of keystrokes into a single request.
    const t = setTimeout(() => { load(); }, 300);
    return () => clearTimeout(t);
  }, [load]);

  function flash(msg) {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3000);
  }

  async function statusAction(action, label) {
    setBusyId(action);
    setError('');
    try {
      const fn = { publish: orgApi.publish, unpublish: orgApi.unpublish, close: orgApi.close, cancel: orgApi.cancel }[action];
      const res = await fn(token, eventId);
      setEvent(res.event);
      flash(label);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  }

  async function checkIn(reg) {
    setBusyId('checkin-' + reg._id);
    try {
      await orgApi.checkIn(token, eventId, reg._id);
      // Optimistic update: the row shows checked-in at once instead of
      // waiting for the (slow) reload to come back.
      const now = new Date().toISOString();
      setRegs((rs) => rs.map((r) => (r._id === reg._id ? { ...r, checkedInAt: now } : r)));
      flash(`${reg.name} checked in.`);
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Check-in failed.');
    } finally {
      setBusyId(null);
    }
  }

  async function cancelReg(reg) {
    setBusyId('cancel-' + reg._id);
    try {
      await orgApi.cancelRegistration(token, eventId, reg._id);
      flash(`Registration for ${reg.name} cancelled and seats released.`);
      setConfirm(null);
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not cancel the registration.');
    } finally {
      setBusyId(null);
    }
  }

  async function deleteEvent() {
    setBusyId('delete');
    try {
      await orgApi.deleteEvent(token, eventId);
      window.location.hash = '#/dashboard';
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not delete the event.');
      setBusyId(null);
      setConfirm(null);
    }
  }

  async function exportCsv() {
    setExporting(true);
    setError('');
    try {
      await orgApi.exportCsv(token, eventId, `${event?.slug || 'event'}-registrations.csv`);
      flash('CSV downloaded.');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Export failed.');
    } finally {
      setExporting(false);
    }
  }

  function applyFilters(e) {
    e.preventDefault();
    setPage(1);
    load();
  }

  if (loading) return <div className="container"><Loading label="Loading event…" /></div>;
  if (error && !event) {
    return (
      <div className="container page">
        <div className="alert alert-error">{error}</div>
        <a className="btn" href="#/dashboard">Back to dashboard</a>
      </div>
    );
  }

  const totalSeats = tickets.reduce((s, t) => s + (t.quantity || 0), 0);
  const totalSold = tickets.reduce((s, t) => s + (t.soldCount || 0), 0);
  const totalRemaining = tickets.reduce((s, t) => s + (t.remaining ?? (t.quantity || 0) - (t.soldCount || 0)), 0);
  const categories = [...new Set(tickets.map((t) => t.name))];

  return (
    <div className="container-wide page">
      <div className="page-head" style={{ display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div>
          <div className="eyebrow">Manage event</div>
          <h1>{event.name}</h1>
          <p className="lede">
            {fmtDate(event.date)} · {event.venue || event.mode} · <StatusBadge status={event.status} />
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <a className="btn" href={`#/event/${event.slug}`} target="_blank" rel="noreferrer">View public page</a>
          <a className="btn" href={`#/events/${eventId}/edit`}>Edit event</a>
          <a className="btn" href="#/dashboard">Dashboard</a>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-num">{total}</div>
          <div className="stat-label">Total registrations</div>
        </div>
        <div className="stat-card">
          <div className="stat-num">{totalRemaining}</div>
          <div className="stat-label">Seats remaining (of {totalSeats})</div>
        </div>
        <div className="stat-card">
          <div className="stat-num">{totalSold}</div>
          <div className="stat-label">Seats sold</div>
        </div>
      </div>

      <div className="section-head"><h2>Registrations over time</h2></div>
      <div className="card">
        <Chart data={stats?.perDay || []} />
      </div>

      <div className="section-head"><h2>Registrations by ticket category</h2></div>
      <div className="card">
        {(stats?.perCategory || []).length === 0 && tickets.length === 0 && (
          <p className="card-sub" style={{ margin: 0 }}>No ticket categories yet.</p>
        )}
        {(stats?.perCategory || []).map((c) => (
          <div className="list-row" key={c.category}>
            <div className="grow"><strong>{c.category}</strong></div>
            <span>{c.count} registered</span>
          </div>
        ))}
        {tickets.map((t) => (
          <div className="list-row" key={t._id}>
            <div className="grow">
              <strong>{t.name}</strong>
              <div className="card-sub">{t.soldCount || 0} sold · {t.remaining ?? 0} left of {t.quantity}</div>
            </div>
            <span className="card-sub">{t.price ? `₹${t.price}` : 'Free'}</span>
          </div>
        ))}
      </div>

      <div className="section-head">
        <h2>Participants</h2>
        <button type="button" className="btn" disabled={exporting} onClick={exportCsv}>
          {exporting ? 'Exporting…' : '⬇ Export CSV'}
        </button>
      </div>

      <form onSubmit={applyFilters} className="toolbar">
        <input type="search" placeholder="Search name, email or phone…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search participants" />
        <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filter by category">
          <option value="">All categories</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option>
          <option value="confirmed">Confirmed</option>
          <option value="cancelled">Cancelled</option>
          <option value="waitlisted">Waitlisted</option>
        </select>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Filter by date" />
        <button type="submit" className="btn btn-primary">Filter</button>
        {(q || category || status || date) && (
          <button type="button" className="btn btn-ghost" onClick={() => { setQ(''); setCategory(''); setStatus(''); setDate(''); setPage(1); }}>Clear</button>
        )}
      </form>

      {regs.length === 0 ? (
        <div className="card">
          <EmptyState icon="🎟" title="No participants yet" text="Registrations will appear here as soon as people sign up." />
        </div>
      ) : (
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr><th>Participant</th><th>Ticket</th><th>Registered</th><th>Status</th><th>Check-in</th><th></th></tr>
            </thead>
            <tbody>
              {regs.map((r) => (
                <tr key={r._id}>
                  <td>
                    <span className="row-title">{r.name}</span>
                    <div className="card-sub">{r.email}{r.phone ? ` · ${r.phone}` : ''}</div>
                    <div className="card-sub">ID: {r.registrationId}</div>
                  </td>
                  <td>{r.ticketCategory} × {r.quantity || 1}</td>
                  <td>{fmtDateTime(r.createdAt)}</td>
                  <td>
                    {r.status === 'confirmed' && <span className="badge badge-published">Confirmed</span>}
                    {r.status === 'cancelled' && <span className="badge badge-cancelled">Cancelled</span>}
                    {r.status === 'waitlisted' && <span className="badge badge-unpublished">Waitlisted</span>}
                  </td>
                  <td>
                    {r.checkedInAt ? (
                      <span style={{ color: 'var(--ok)', fontWeight: 600 }}>✓ {fmtDateTime(r.checkedInAt)}</span>
                    ) : r.status === 'confirmed' ? (
                      <button type="button" className="btn btn-sm btn-primary" disabled={busyId === 'checkin-' + r._id} onClick={() => checkIn(r)}>
                        Check in
                      </button>
                    ) : (
                      <span className="card-sub">—</span>
                    )}
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <a className="btn btn-sm" href={`#/ticket/${r.registrationId}`}>Ticket</a>{' '}
                    {r.status !== 'cancelled' && (
                      <button type="button" className="btn btn-sm" disabled={busyId === 'cancel-' + r._id}
                        onClick={() => setConfirm({ type: 'cancel-reg', reg: r })}>
                        Cancel
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <div className="pagination">
          <span className="page-info">Page {page} of {pages} · {total} total</span>
          <button type="button" className="btn btn-sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>← Previous</button>
          <button type="button" className="btn btn-sm" disabled={page >= pages} onClick={() => setPage((p) => Math.min(pages, p + 1))}>Next →</button>
        </div>
      )}

      <div className="section-head"><h2>Event actions</h2></div>
      <div className="card">
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {event.status !== 'published' && (
            <button type="button" className="btn btn-primary" disabled={busyId === 'publish'} onClick={() => statusAction('publish', 'Event published.')}>Publish</button>
          )}
          {event.status === 'published' && (
            <>
              <button type="button" className="btn" disabled={busyId === 'unpublish'} onClick={() => statusAction('unpublish', 'Event unpublished.')}>Unpublish</button>
              <button type="button" className="btn" disabled={busyId === 'close'} onClick={() => statusAction('close', 'Registrations closed.')}>Close registrations</button>
            </>
          )}
          {event.status !== 'cancelled' && (
            <button type="button" className="btn btn-danger" disabled={busyId === 'cancel'} onClick={() => setConfirm({ type: 'cancel-event' })}>Cancel event</button>
          )}
          <button type="button" className="btn btn-danger" disabled={busyId === 'delete'} onClick={() => setConfirm({ type: 'delete-event' })}>Delete event</button>
        </div>
        <p className="hint" style={{ marginTop: 12 }}>
          Availability: {availability?.totalRegistered ?? total} registered overall.
        </p>
      </div>

      {confirm?.type === 'cancel-reg' && (
        <ConfirmDialog
          title="Cancel this registration?"
          message={`Cancel ${confirm.reg.name}'s registration (${confirm.reg.ticketCategory} × ${confirm.reg.quantity})? Their seats will be released back to the event.`}
          confirmLabel="Cancel registration"
          busy={busyId === 'cancel-' + confirm.reg._id}
          onConfirm={() => cancelReg(confirm.reg)}
          onCancel={() => setConfirm(null)}
        />
      )}
      {confirm?.type === 'cancel-event' && (
        <ConfirmDialog
          title="Cancel this event?"
          message={`Cancel “${event.name}”? Registrations will stop and the event will no longer be public.`}
          confirmLabel="Cancel event"
          busy={busyId === 'cancel'}
          onConfirm={() => { setConfirm(null); statusAction('cancel', 'Event cancelled.'); }}
          onCancel={() => setConfirm(null)}
        />
      )}
      {confirm?.type === 'delete-event' && (
        <ConfirmDialog
          title="Delete this event?"
          message={`“${event.name}” and all of its registrations will be permanently deleted. This cannot be undone.`}
          confirmLabel="Delete forever"
          busy={busyId === 'delete'}
          onConfirm={deleteEvent}
          onCancel={() => setConfirm(null)}
        />
      )}
    </div>
  );
}
