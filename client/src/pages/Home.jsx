import { useEffect, useState } from 'react';
import { publicApi, imgUrl } from '../lib/api.js';
import { fmtDate } from '../lib/utils.js';
import { Loading, EmptyState } from '../components/ui.jsx';

export default function Home() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    publicApi
      .listEvents()
      .then((d) => setEvents(d.events || []))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <section className="hero">
        <div className="container">
          <div className="eyebrow">Evently · Events, minus the fuss</div>
          <h1>
            Find an event. <em>Show up.</em> That&rsquo;s the whole job.
          </h1>
          <p className="lede">
            Evently is where organisers publish events and people register in under a minute —
            pick a ticket, fill the form, get your QR ticket.
          </p>
          <div className="hero-actions">
            <a className="btn btn-primary" href="#/signup">Create an event — it&rsquo;s free</a>
            <a className="btn" href="#/login">Organiser sign in</a>
          </div>
        </div>
      </section>

      <div className="container page">
        <div className="section-head">
          <h2>Upcoming events</h2>
          <span className="card-sub">{loading ? 'Loading…' : `${events.length} live right now`}</span>
        </div>
        {loading && <Loading label="Loading events…" />}
        {error && <div className="alert alert-error">{error}</div>}
        {!loading && !error && events.length === 0 && (
          <EmptyState
            icon="📅"
            title="No events yet"
            text="Nothing is published at the moment — check back soon, or create the first one."
            action={<a className="btn btn-primary" href="#/signup">Create an event</a>}
          />
        )}
        <div className="event-grid">
          {events.map((ev) => (
            <article className="event-card" key={ev._id}>
              <a href={`#/event/${ev.slug}`} className="event-card-banner" aria-label={ev.name}>
                {ev.banner ? (
                  <img src={imgUrl(ev.banner)} alt="" />
                ) : (
                  <span className="banner-fallback" aria-hidden="true">
                    {ev.name ? ev.name[0].toUpperCase() : 'E'}
                  </span>
                )}
              </a>
              <div className="event-card-body">
                <div>
                  {ev.category && <span className="chip">{ev.category}</span>}
                  {ev.mode && <span className="chip" style={{ marginLeft: 6 }}>{ev.mode}</span>}
                </div>
                <h3>
                  <a href={`#/event/${ev.slug}`}>{ev.name}</a>
                </h3>
                <div className="event-card-meta">
                  <span>📅 {fmtDate(ev.date)}{ev.startTime ? ` · ${ev.startTime}` : ''}</span>
                  <span>📍 {ev.venue || 'Online'}</span>
                </div>
                {ev.description && (
                  <p className="card-sub" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                    {ev.description}
                  </p>
                )}
                <div className="event-card-foot">
                  {ev.logo ? (
                    <img src={imgUrl(ev.logo)} alt="" style={{ width: 28, height: 28, borderRadius: '50%', objectFit: 'cover' }} />
                  ) : (
                    <span />
                  )}
                  <a className="btn btn-sm btn-primary" href={`#/event/${ev.slug}`}>View &amp; register →</a>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
