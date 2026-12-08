import { useEffect, useState } from 'react';
import { publicApi, ApiError, imgUrl } from '../lib/api.js';
import { fmtDate, fmtDateTime } from '../lib/utils.js';
import { Loading } from '../components/ui.jsx';

export default function TicketPage({ registrationId }) {
  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    publicApi
      .getTicket(registrationId)
      .then((d) => setTicket(d.ticket))
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load this ticket.'))
      .finally(() => setLoading(false));
  }, [registrationId]);

  function downloadQr() {
    if (!ticket?.qrCode) return;
    const a = document.createElement('a');
    a.href = ticket.qrCode;
    a.download = `ticket-${ticket.registrationId}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  if (loading) return <div className="container"><Loading label="Loading your ticket…" /></div>;
  if (error || !ticket) {
    return (
      <div className="container page">
        <div className="alert alert-error">{error || 'Ticket not found.'}</div>
        <p className="card-sub">Check the registration ID in your confirmation email — it looks like <code>EVT-XXXXXX</code>.</p>
        <a className="btn" href="#/">Browse events</a>
      </div>
    );
  }

  const ev = ticket.event || {};
  return (
    <div className="container page">
      <div className="card" style={{ maxWidth: 560, margin: '0 auto' }}>
        {ev.banner && (
          <img src={imgUrl(ev.banner)} alt="" style={{ height: 140, width: '100%', objectFit: 'cover', borderRadius: 8, marginBottom: 16 }} />
        )}
        <div className="eyebrow">Your ticket</div>
        <h1 style={{ fontSize: 28 }}>{ev.name || 'Event ticket'}</h1>
        <p className="card-sub">
          {fmtDate(ev.date)}{ev.startTime ? ` · ${ev.startTime}` : ''}{ev.endTime ? ` – ${ev.endTime}` : ''} · {ev.venue || ev.mode || ''}
        </p>
        {ticket.checkedInAt ? (
          <div className="alert alert-success">✓ Checked in at {fmtDateTime(ticket.checkedInAt)}</div>
        ) : ticket.status === 'cancelled' ? (
          <div className="alert alert-error">This registration was cancelled.</div>
        ) : (
          <div className="alert alert-info">Show this QR code at the entrance to check in.</div>
        )}
        <dl className="kv">
          <dt>Registration ID</dt><dd><strong>{ticket.registrationId}</strong></dd>
          <dt>Name</dt><dd>{ticket.name}</dd>
          <dt>Email</dt><dd>{ticket.email}</dd>
          <dt>Ticket</dt><dd>{ticket.ticketCategory} × {ticket.quantity}</dd>
          <dt>Status</dt><dd>{ticket.status}</dd>
          <dt>Registered</dt><dd>{fmtDateTime(ticket.registeredAt)}</dd>
        </dl>
        {ticket.qrCode && (
          <div className="qr-box">
            <img src={ticket.qrCode} alt={`QR code for registration ${ticket.registrationId}`} />
          </div>
        )}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
          {ticket.qrCode && (
            <button type="button" className="btn btn-primary" onClick={downloadQr}>
              ⬇ Download ticket (QR)
            </button>
          )}
          {ev.name && (
            <a className="btn" href="#/">Browse more events</a>
          )}
        </div>
      </div>
    </div>
  );
}
