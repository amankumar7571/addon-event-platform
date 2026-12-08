import { imgUrl } from '../lib/api.js';

// Renders one landing-page section by type.
export default function SectionRenderer({ section, event }) {
  if (!section.visible) return null;
  const items = section.items || [];
  switch (section.type) {
    case 'about':
    case 'custom':
      return (
        <section className="pub-section">
          <h2>{section.title}</h2>
          {section.body && <p className="body-text">{section.body}</p>}
          {items.map((it, i) => (
            <div key={i} style={{ marginTop: 12 }}>
              {it.image && <img src={imgUrl(it.image)} alt={it.title || ''} style={{ maxHeight: 220, borderRadius: 10, marginBottom: 8 }} />}
              {it.title && <h4>{it.title}</h4>}
              {it.subtitle && <p className="card-sub">{it.subtitle}</p>}
              {it.text && <p className="body-text">{it.text}</p>}
            </div>
          ))}
        </section>
      );
    case 'schedule':
      return (
        <section className="pub-section">
          <h2>{section.title}</h2>
          {section.body && <p className="body-text">{section.body}</p>}
          <ul className="timeline">
            {items.map((it, i) => (
              <li key={i}>
                <span className="time">{it.subtitle || ''}</span>
                <span>
                  <strong>{it.title}</strong>
                  {it.text && <div className="card-sub">{it.text}</div>}
                </span>
              </li>
            ))}
          </ul>
          {!items.length && <p className="card-sub">Schedule will be announced soon.</p>}
        </section>
      );
    case 'speakers':
      return (
        <section className="pub-section">
          <h2>{section.title}</h2>
          {section.body && <p className="body-text">{section.body}</p>}
          <div className="speaker-grid">
            {items.map((it, i) => (
              <div className="speaker-card" key={i}>
                {it.image && <img src={imgUrl(it.image)} alt={it.title || ''} />}
                <h4>{it.title}</h4>
                {it.subtitle && <div className="role">{it.subtitle}</div>}
                {it.text && <p className="card-sub" style={{ marginTop: 6 }}>{it.text}</p>}
              </div>
            ))}
          </div>
          {!items.length && <p className="card-sub">Speakers will be announced soon.</p>}
        </section>
      );
    case 'sponsors':
      return (
        <section className="pub-section">
          <h2>{section.title}</h2>
          {section.body && <p className="body-text">{section.body}</p>}
          {items.length ? (
            <div className="sponsor-row">
              {items.map((it, i) => (
                <span className="chip" key={i} title={it.text || ''}>{it.title}</span>
              ))}
            </div>
          ) : (
            <p className="card-sub">Our sponsors make this event possible.</p>
          )}
        </section>
      );
    case 'venue':
      return (
        <section className="pub-section">
          <h2>{section.title}</h2>
          {section.body && <p className="body-text">{section.body}</p>}
          {event?.venue && (
            <p>
              <strong>Venue:</strong> {event.venue}
            </p>
          )}
          {items.map((it, i) => (
            <div key={i} style={{ marginTop: 8 }}>
              {it.title && <h4>{it.title}</h4>}
              {it.text && <p className="body-text">{it.text}</p>}
            </div>
          ))}
        </section>
      );
    case 'faqs':
      return (
        <section className="pub-section">
          <h2>{section.title}</h2>
          {section.body && <p className="body-text">{section.body}</p>}
          {items.map((it, i) => (
            <details className="faq-item" key={i}>
              <summary>
                {it.title} <span aria-hidden="true">+</span>
              </summary>
              <div className="faq-body">{it.text}</div>
            </details>
          ))}
          {!items.length && <p className="card-sub">No questions yet.</p>}
        </section>
      );
    case 'contact':
      return (
        <section className="pub-section">
          <h2>{section.title}</h2>
          {section.body && <p className="body-text">{section.body}</p>}
          {event?.organizerName && <p><strong>Organiser:</strong> {event.organizerName}</p>}
          {event?.organizerEmail && (
            <p><strong>Email:</strong> <a href={`mailto:${event.organizerEmail}`}>{event.organizerEmail}</a></p>
          )}
          {event?.organizerPhone && <p><strong>Phone:</strong> {event.organizerPhone}</p>}
          {event?.contactInfo && <p className="body-text">{event.contactInfo}</p>}
          {items.map((it, i) => (
            <div key={i} style={{ marginTop: 8 }}>
              {it.title && <h4>{it.title}</h4>}
              {it.text && <p className="body-text">{it.text}</p>}
            </div>
          ))}
        </section>
      );
    default:
      return null;
  }
}
