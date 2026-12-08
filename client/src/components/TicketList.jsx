import { fmtPrice } from '../lib/utils.js';

// Ticket category list on the public event page.
//
// A category is unclickable when it is sold out, its sale window is closed,
// the page is a preview, or the EVENT cap is reached (capReached). The cap
// check is display-only: the server still enforces it atomically and
// answers 409 if a race slips through — this just keeps the visitor from
// opening a form that cannot succeed.
export default function TicketList({
  tickets,
  selectedTicketId,
  onSelect,
  preview,
  open,
  openReason,
  eventStatus,
  eventSoldOut,
  capReached,
}) {
  return (
    <section className="pub-section" id="tickets">
      <h2>Tickets</h2>
      {!open && !preview && (
        <div className="alert alert-warn">
          Registration is currently closed{openReason ? `: ${openReason}` : '.'}
        </div>
      )}
      {eventStatus !== 'published' && !preview && (
        <div className="alert alert-info">This event is {eventStatus}. Registrations open once it is published.</div>
      )}
      {eventSoldOut && !preview && (
        <div className="alert alert-error" data-testid="sold-out-banner">
          This event is sold out — registration is closed.
        </div>
      )}
      {tickets.length === 0 && <p className="card-sub">No ticket categories yet.</p>}
      {tickets.map((t) => {
        const remaining = t.remaining ?? 0;
        const soldOut = remaining <= 0 || capReached;
        const lowStock = !soldOut && remaining <= 10;
        const saleNotStarted = t.saleStartsAt && new Date(t.saleStartsAt) > new Date();
        const saleEnded = t.saleEndsAt && new Date(t.saleEndsAt) < new Date();
        const pickable = !soldOut && !saleNotStarted && !saleEnded && !preview;
        return (
          <div
            key={t._id}
            className={`ticket-card ${selectedTicketId === t._id ? 'selected' : ''} ${soldOut ? 'soldout' : ''}`}
            onClick={() => {
              if (pickable) onSelect(t._id);
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && pickable) onSelect(t._id);
            }}
          >
            <div className="grow">
              <h4>{t.name}</h4>
              {t.description && <p className="card-sub">{t.description}</p>}
              <p className="card-sub" style={{ marginTop: 6 }}>
                {soldOut ? (
                  <strong style={{ color: 'var(--danger)' }}>
                    {capReached && remaining > 0 ? 'Sold out — event full' : 'Sold out'}
                  </strong>
                ) : saleNotStarted ? (
                  `Sales start ${new Date(t.saleStartsAt).toLocaleString('en-IN')}`
                ) : saleEnded ? (
                  'Sales ended'
                ) : lowStock ? (
                  <strong data-testid="low-stock" style={{ color: 'var(--danger)' }}>
                    Only {remaining} left!
                  </strong>
                ) : (
                  `${remaining} seat${remaining === 1 ? '' : 's'} left`
                )}
                {t.maxPerOrder ? ` · max ${t.maxPerOrder} per order` : ''}
              </p>
            </div>
            <div className="price">{fmtPrice(t.price)}</div>
          </div>
        );
      })}
    </section>
  );
}
