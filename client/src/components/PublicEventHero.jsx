import { imgUrl } from '../lib/api.js';
import { fmtDate } from '../lib/utils.js';

// Hero block of the public event page: banner, organizer, title, meta,
// description, and the registration-count line.
//
// Sold-out / low-stock states are DISPLAY ONLY, derived from the
// already-fetched availability data (totalRegistered + maxRegistrations).
// They never decide whether a seat exists — the server's atomic 409 guard
// is the only enforcement. Showing the state here just stops a visitor
// from opening a form that can only fail on submit.
export default function PublicEventHero({ event, totalRegistered, seatsLeft, eventSoldOut }) {
  return (
    <div className="pub-hero">
      {event.banner && (
        <div className="pub-banner">
          <img src={imgUrl(event.banner)} alt={`${event.name} banner`} />
        </div>
      )}
      <div className="pub-hero-body">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          {event.logo && (
            <img src={imgUrl(event.logo)} alt="Event logo" style={{ width: 64, height: 64, objectFit: 'contain', borderRadius: 10, border: '1px solid var(--line)' }} />
          )}
          <div>
            {event.org?.name && <div className="eyebrow" style={{ marginBottom: 2 }}>Organised by {event.org.name}</div>}
            <h1>{event.name}</h1>
          </div>
        </div>
        <div className="pub-meta">
          <span>📅 <b>{fmtDate(event.date)}</b>{event.startTime ? ` · ${event.startTime}` : ''}{event.endTime ? ` – ${event.endTime}` : ''}</span>
          <span>📍 <b>{event.venue || (event.mode === 'online' ? 'Online' : 'Venue to be announced')}</b></span>
          <span>🎟 <b>{event.mode ? event.mode[0].toUpperCase() + event.mode.slice(1) : ''}</b></span>
          {event.category && <span className="chip">{event.category}</span>}
        </div>
        {event.description && <p className="lede" style={{ color: 'inherit' }}>{event.description}</p>}
        {event.org?.description && <p className="card-sub">{event.org.description}</p>}
        {eventSoldOut ? (
          <div className="alert alert-error" data-testid="sold-out-banner" style={{ marginTop: 12 }}>
            Sold out — all seats are taken. Registration is closed for this event.
          </div>
        ) : seatsLeft !== null && seatsLeft <= 10 ? (
          <div className="alert alert-warn" data-testid="low-seats-banner" style={{ marginTop: 12 }}>
            Only {seatsLeft} seat{seatsLeft === 1 ? '' : 's'} left — register soon, they go fast.
          </div>
        ) : (
          <p className="card-sub">
            {totalRegistered} registered
            {seatsLeft !== null ? ` · ${seatsLeft} of ${event.maxRegistrations} seats left` : ''}
          </p>
        )}
      </div>
    </div>
  );
}
