import { useEffect, useState } from 'react';
import { publicApi, ApiError } from '../lib/api.js';
import { Loading } from '../components/ui.jsx';
import PublicEventPage from '../components/PublicEventPage.jsx';

export default function PublicEvent({ slug }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState(null);

  useEffect(() => {
    setLoading(true);
    setError('');
    publicApi
      .getEvent(slug)
      .then(setData)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load this event.'))
      .finally(() => setLoading(false));
  }, [slug]);

  function downloadQr(reg) {
    if (!reg.qrCode) return;
    const a = document.createElement('a');
    a.href = reg.qrCode;
    a.download = `ticket-${reg.registrationId}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  if (loading) return <div className="container"><Loading label="Loading event…" /></div>;
  if (error || !data) {
    return (
      <div className="container page">
        <div className="alert alert-error">{error || 'Event not found.'}</div>
        <a className="btn" href="#/">Browse all events</a>
      </div>
    );
  }

  if (confirmation) {
    const reg = confirmation;
    return (
      <div className="container page">
        <div className="card" style={{ maxWidth: 560, margin: '0 auto' }}>
          <div className="confirm-head">
            <div className="check" aria-hidden="true">✓</div>
            <h1 style={{ fontSize: 30 }}>You&rsquo;re registered!</h1>
            <p className="lede">Show this QR code at the entrance to check in.</p>
          </div>
          <dl className="kv" style={{ marginTop: 20 }}>
            <dt>Registration ID</dt><dd><strong>{reg.registrationId}</strong></dd>
            <dt>Name</dt><dd>{reg.name}</dd>
            <dt>Email</dt><dd>{reg.email}</dd>
            <dt>Event</dt><dd>{reg.eventName}</dd>
            <dt>Ticket</dt><dd>{reg.ticketCategory} × {reg.quantity}</dd>
          </dl>
          {reg.qrCode && (
            <div className="qr-box">
              <img src={reg.qrCode} alt={`QR code for registration ${reg.registrationId}`} />
              <p className="card-sub">Save this code — it is your ticket.</p>
            </div>
          )}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
            {reg.qrCode && (
              <button type="button" className="btn btn-primary" onClick={() => downloadQr(reg)}>
                ⬇ Download ticket (QR)
              </button>
            )}
            <a className="btn" href={`#/ticket/${reg.registrationId}`}>View ticket page</a>
            <a className="btn" href="#/">Browse more events</a>
          </div>
          <p className="hint" style={{ textAlign: 'center', marginTop: 16 }}>
            A confirmation email has been sent to {reg.email} (if the organiser enabled email).
          </p>
        </div>
      </div>
    );
  }

  return (
    <PublicEventPage
      event={data.event}
      availability={data.availability}
      registrationOpen={data.registrationOpen}
      onRegistered={setConfirmation}
    />
  );
}
