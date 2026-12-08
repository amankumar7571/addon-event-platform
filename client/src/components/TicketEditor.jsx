import { uid, datetimeInputValue } from '../lib/utils.js';

export function blankTicket() {
  return {
    _id: 'new-' + uid(),
    name: '',
    description: '',
    price: 0,
    quantity: 50,
    maxPerOrder: 5,
    saleStartsAt: '',
    saleEndsAt: '',
    isHidden: false,
    sortOrder: 0,
  };
}

// Ticket category editor shared by the wizard (step 3) and the editor Tickets tab.
export default function TicketEditor({ tickets, onChange, disabled = false }) {
  function update(idx, patch) {
    const next = tickets.map((t, i) => (i === idx ? { ...t, ...patch } : t));
    onChange(next);
  }
  function remove(idx) {
    onChange(tickets.filter((_, i) => i !== idx));
  }
  function add() {
    onChange([...tickets, { ...blankTicket(), sortOrder: tickets.length }]);
  }

  return (
    <div>
      {tickets.map((t, i) => {
        // Stable per-ticket id base so every label is associated with its
        // input (htmlFor/id). t._id is a Mongo id or a 'new-…' client id.
        const tid = (suffix) => `tk-${t._id}-${suffix}`;
        return (
        <div className="card ticket-row" key={t._id || i} style={{ marginBottom: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <h4 style={{ margin: 0 }}>{t.name || `Ticket ${i + 1}`}</h4>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              {t.soldCount > 0 && <span className="chip">{t.soldCount} sold</span>}
              {t.remaining !== undefined && <span className="chip">{t.remaining} left</span>}
              <button type="button" className="icon-btn danger" aria-label="Remove ticket" disabled={disabled} onClick={() => remove(i)}>
                ✕
              </button>
            </div>
          </div>
          <div className="field-row two" style={{ marginTop: 12 }}>
            <div className="field">
              <label htmlFor={tid('name')}>Category name *</label>
              <input id={tid('name')} type="text" value={t.name || ''} disabled={disabled} placeholder="e.g. General, VIP, Student Pass"
                onChange={(e) => update(i, { name: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor={tid('price')}>Price (₹) — 0 = free</label>
              <input id={tid('price')} type="number" min="0" value={t.price ?? 0} disabled={disabled}
                onChange={(e) => update(i, { price: Number(e.target.value) || 0 })} />
            </div>
          </div>
          <div className="field">
            <label htmlFor={tid('desc')}>Description</label>
            <input id={tid('desc')} type="text" value={t.description || ''} disabled={disabled} placeholder="What does this ticket include?"
              onChange={(e) => update(i, { description: e.target.value })} />
          </div>
          <div className="field-row three">
            <div className="field">
              <label htmlFor={tid('qty')}>Total seats *</label>
              <input id={tid('qty')} type="number" min="1" value={t.quantity ?? 50} disabled={disabled}
                onChange={(e) => update(i, { quantity: Number(e.target.value) || 1 })} />
            </div>
            <div className="field">
              <label htmlFor={tid('maxPer')}>Max per order</label>
              <input id={tid('maxPer')} type="number" min="1" max="20" value={t.maxPerOrder ?? 5} disabled={disabled}
                onChange={(e) => update(i, { maxPerOrder: Number(e.target.value) || 1 })} />
            </div>
            <div className="field">
              <label className="check-line" style={{ marginTop: 24 }}>
                <input type="checkbox" checked={!!t.isHidden} disabled={disabled}
                  onChange={(e) => update(i, { isHidden: e.target.checked })} />
                Hidden from public
              </label>
            </div>
          </div>
          <div className="field-row two">
            <div className="field">
              <label htmlFor={tid('saleStart')}>Sale starts</label>
              <input id={tid('saleStart')} type="datetime-local" value={datetimeInputValue(t.saleStartsAt)} disabled={disabled}
                onChange={(e) => update(i, { saleStartsAt: e.target.value || '' })} />
            </div>
            <div className="field">
              <label htmlFor={tid('saleEnd')}>Sale ends</label>
              <input id={tid('saleEnd')} type="datetime-local" value={datetimeInputValue(t.saleEndsAt)} disabled={disabled}
                onChange={(e) => update(i, { saleEndsAt: e.target.value || '' })} />
            </div>
          </div>
        </div>
        );
      })}
      {tickets.length === 0 && (
        <div className="alert alert-warn">No ticket categories yet. Add at least one so people can register.</div>
      )}
      <button type="button" className="btn" disabled={disabled} onClick={add}>+ Add ticket category</button>
    </div>
  );
}
