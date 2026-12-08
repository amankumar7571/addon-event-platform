import { imgUrl } from '../lib/api.js';
import { dateInputValue, datetimeInputValue } from '../lib/utils.js';
import TicketEditor from './TicketEditor.jsx';
import { FieldEditor, SectionEditor } from './FieldEditor.jsx';
import PublicEventPage from './PublicEventPage.jsx';

// Tab panels of the event editor, split out of pages/EventEdit.jsx so no
// single file carries the whole editor. Each tab is a pure function of its
// props: the event draft (`ev`), field setters, and the save/upload/status
// actions owned by EventEdit. Nothing here calls the API directly.

export const CATEGORIES = ['Technology', 'Business', 'Education', 'Health', 'Arts & Culture', 'Sports', 'Community', 'Other'];
export const TEMPLATES = [
  { value: 'classic', name: 'Classic', desc: 'Centred hero, serif headings, sections stacked with dividers.' },
  { value: 'modern', name: 'Modern', desc: 'Dark hero band, bold section markers, card-style tickets.' },
  { value: 'minimal', name: 'Minimal', desc: 'No banner, quiet small-caps headings, lots of whitespace.' },
];
export const FONTS = [
  { value: "Georgia, 'Palatino Linotype', serif", label: 'Serif (Georgia)' },
  { value: "Inter, system-ui, sans-serif", label: 'Sans (Inter)' },
  { value: "'Segoe UI', system-ui, sans-serif", label: 'Sans (Segoe UI)' },
  { value: "'Courier New', monospace", label: 'Monospace' },
];

export function DetailsTab({ ev, setField, save, saving }) {
  return (
    <div className="card">
      <div className="field">
        <label htmlFor="e-name">Event name *</label>
        <input id="e-name" type="text" value={ev.name || ''} onChange={(e) => setField('name', e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="e-desc">Description</label>
        <textarea id="e-desc" value={ev.description || ''} onChange={(e) => setField('description', e.target.value)} />
      </div>
      <div className="field-row three">
        <div className="field">
          <label htmlFor="e-cat">Category</label>
          <select id="e-cat" value={ev.category || ''} onChange={(e) => setField('category', e.target.value)}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="e-mode">Mode</label>
          <select id="e-mode" value={ev.mode || 'offline'} onChange={(e) => setField('mode', e.target.value)}>
            <option value="offline">In person</option>
            <option value="online">Online</option>
            <option value="hybrid">Hybrid</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="e-date">Date *</label>
          <input id="e-date" type="date" value={dateInputValue(ev.date)} onChange={(e) => setField('date', e.target.value)} />
        </div>
      </div>
      <div className="field-row three">
        <div className="field">
          <label htmlFor="e-start">Start time</label>
          <input id="e-start" type="time" value={ev.startTime || ''} onChange={(e) => setField('startTime', e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="e-end">End time</label>
          <input id="e-end" type="time" value={ev.endTime || ''} onChange={(e) => setField('endTime', e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="e-venue">Venue / online link</label>
          <input id="e-venue" type="text" value={ev.venue || ''} onChange={(e) => setField('venue', e.target.value)} />
        </div>
      </div>
      <div className="field-row three">
        <div className="field">
          <label htmlFor="e-org">Organiser name</label>
          <input id="e-org" type="text" value={ev.organizerName || ''} onChange={(e) => setField('organizerName', e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="e-orgemail">Organiser email</label>
          <input id="e-orgemail" type="email" value={ev.organizerEmail || ''} onChange={(e) => setField('organizerEmail', e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="e-orgphone">Organiser phone</label>
          <input id="e-orgphone" type="tel" value={ev.organizerPhone || ''} onChange={(e) => setField('organizerPhone', e.target.value)} />
        </div>
      </div>
      <div className="field">
        <label htmlFor="e-contact">Contact info (shown on the public page)</label>
        <textarea id="e-contact" value={ev.contactInfo || ''} onChange={(e) => setField('contactInfo', e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="e-video">Video URL (YouTube — shown on the public page)</label>
        <input id="e-video" type="url" value={ev.videoUrl || ''} placeholder="https://www.youtube.com/watch?v=…"
          onChange={(e) => setField('videoUrl', e.target.value)} />
      </div>
      <button
        type="button"
        className="btn btn-primary"
        disabled={saving}
        onClick={() =>
          save({
            name: ev.name, description: ev.description, category: ev.category, mode: ev.mode,
            date: ev.date, startTime: ev.startTime, endTime: ev.endTime, venue: ev.venue,
            organizerName: ev.organizerName, organizerEmail: ev.organizerEmail, organizerPhone: ev.organizerPhone,
            contactInfo: ev.contactInfo, videoUrl: ev.videoUrl,
          }, 'Details saved.')
        }
      >
        {saving ? 'Saving…' : 'Save details'}
      </button>
    </div>
  );
}

export function LandingTab({
  ev, setField, setTheme, save, saving,
  upload, pasteImage, bannerUrl, setBannerUrl, logoUrl, setLogoUrl,
  showPreview, setShowPreview, previewWidth, setPreviewWidth, previewAvailability,
}) {
  return (
    <div>
      <div className="card">
        <h2 className="card-title">Template</h2>
        <div className="template-pick" style={{ marginTop: 12 }}>
          {TEMPLATES.map((t) => (
            <button
              key={t.value}
              type="button"
              className={`template-card ${ev.theme?.template === t.value ? 'selected' : ''}`}
              onClick={() => setTheme({ template: t.value })}
            >
              <div className="tpl-name">{t.name}</div>
              <div className="tpl-desc">{t.desc}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="card">
        <h2 className="card-title">Theme</h2>
        <div className="color-row" style={{ marginTop: 12 }}>
          <label className="color-field">
            Primary
            <input type="color" value={ev.theme?.primaryColor || '#e11d48'} onChange={(e) => setTheme({ primaryColor: e.target.value })} />
            {ev.theme?.primaryColor || '#e11d48'}
          </label>
          <label className="color-field">
            Secondary
            <input type="color" value={ev.theme?.secondaryColor || '#1e293b'} onChange={(e) => setTheme({ secondaryColor: e.target.value })} />
            {ev.theme?.secondaryColor || '#1e293b'}
          </label>
          <label className="color-field">
            Background
            <input type="color" value={ev.theme?.backgroundColor || '#ffffff'} onChange={(e) => setTheme({ backgroundColor: e.target.value })} />
            {ev.theme?.backgroundColor || '#ffffff'}
          </label>
          <div className="field" style={{ marginBottom: 0, minWidth: 200 }}>
            <label htmlFor="e-font">Font family</label>
            <select id="e-font" value={ev.theme?.fontFamily || "Inter, system-ui, sans-serif"} onChange={(e) => setTheme({ fontFamily: e.target.value })}>
              {FONTS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
            </select>
          </div>
        </div>
        <div style={{ marginTop: 16 }}>
          <button type="button" className="btn btn-primary" disabled={saving} onClick={() => save({ theme: ev.theme }, 'Theme saved.')}>
            {saving ? 'Saving…' : 'Save theme'}
          </button>
        </div>
      </div>

      <div className="card">
        <h2 className="card-title">Banner &amp; logo</h2>
        <div className="field-row two" style={{ marginTop: 12 }}>
          <div className="field">
            <label htmlFor="e-banner-file">Banner image</label>
            {ev.banner && <img src={imgUrl(ev.banner)} alt="Current banner" style={{ height: 90, width: '100%', objectFit: 'cover', borderRadius: 8, marginBottom: 8 }} />}
            <input id="e-banner-file" type="file" accept="image/*" disabled={saving} onChange={(e) => upload('banner', e.target.files?.[0])} />
            <div className="inline-form" style={{ marginTop: 8 }}>
              <div className="field">
                <label htmlFor="banner-url">…or paste an image URL</label>
                <input id="banner-url" type="url" value={bannerUrl} placeholder="https://…" onChange={(e) => setBannerUrl(e.target.value)} />
              </div>
              <button type="button" className="btn" disabled={saving || !bannerUrl.trim()} onClick={() => pasteImage('banner', bannerUrl)}>Use URL</button>
            </div>
          </div>
          <div className="field">
            <label htmlFor="e-logo-file">Logo</label>
            {ev.logo && <img src={imgUrl(ev.logo)} alt="Current logo" style={{ height: 90, width: 90, objectFit: 'contain', borderRadius: 8, border: '1px solid var(--line)', marginBottom: 8 }} />}
            <input id="e-logo-file" type="file" accept="image/*" disabled={saving} onChange={(e) => upload('logo', e.target.files?.[0])} />
            <div className="inline-form" style={{ marginTop: 8 }}>
              <div className="field">
                <label htmlFor="logo-url">…or paste an image URL</label>
                <input id="logo-url" type="url" value={logoUrl} placeholder="https://…" onChange={(e) => setLogoUrl(e.target.value)} />
              </div>
              <button type="button" className="btn" disabled={saving || !logoUrl.trim()} onClick={() => pasteImage('logo', logoUrl)}>Use URL</button>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <h2 className="card-title">Page sections</h2>
        <p className="card-sub">Drag the ⠿ handle (or use ↑ ↓) to reorder. Toggle a section off to hide it from the public page.</p>
        <div style={{ marginTop: 16 }}>
          <SectionEditor sections={ev.sections || []} onChange={(sections) => setField('sections', sections)} />
        </div>
        <button type="button" className="btn btn-primary" disabled={saving} onClick={() => save({ sections: ev.sections }, 'Sections saved.')}>
          {saving ? 'Saving…' : 'Save sections'}
        </button>
      </div>

      <div className="card">
        <h2 className="card-title">Preview</h2>
        <p className="card-sub">Renders the real public page with your unsaved draft — nothing is saved until you press Save above.</p>
        <div className="preview-toggle" style={{ marginTop: 12 }}>
          <button type="button" className={`btn btn-sm ${showPreview ? 'btn-dark' : ''}`} onClick={() => setShowPreview((v) => !v)}>
            {showPreview ? 'Hide preview' : 'Show preview'}
          </button>
          {showPreview && (
            <>
              <button type="button" className={`btn btn-sm ${previewWidth === 'desktop' ? 'btn-dark' : ''}`} onClick={() => setPreviewWidth('desktop')}>Desktop</button>
              <button type="button" className={`btn btn-sm ${previewWidth === 'mobile' ? 'btn-dark' : ''}`} onClick={() => setPreviewWidth('mobile')}>Mobile (390px)</button>
            </>
          )}
        </div>
        {showPreview && (
          <div className={`preview-frame ${previewWidth === 'mobile' ? 'mobile' : ''}`}>
            <PublicEventPage event={ev} availability={previewAvailability} preview />
          </div>
        )}
      </div>
    </div>
  );
}

export function FormTab({ ev, setField, save, saving }) {
  return (
    <div className="card">
      <h2 className="card-title">Registration form</h2>
      <p className="card-sub">These fields appear on the public registration form. Reorder with ↑ ↓.</p>
      <div style={{ marginTop: 16 }}>
        <FieldEditor fields={ev.formFields || []} onChange={(formFields) => setField('formFields', formFields)} />
      </div>
      <button
        type="button"
        className="btn btn-primary"
        disabled={saving}
        onClick={() => save({ formFields: (ev.formFields || []).filter((f) => f.label && f.label.trim() && f.key) }, 'Form saved.')}
      >
        {saving ? 'Saving…' : 'Save form'}
      </button>
    </div>
  );
}

export function TicketsTab({ tickets, setTickets, save, saving }) {
  return (
    <div className="card">
      <h2 className="card-title">Ticket categories</h2>
      <p className="card-sub">Seat counts update live as people register. Reducing a quantity below seats already sold is rejected by the server.</p>
      <div style={{ marginTop: 16 }}>
        <TicketEditor tickets={tickets} onChange={setTickets} />
      </div>
      <button
        type="button"
        className="btn btn-primary"
        disabled={saving}
        onClick={() => save({ tickets: tickets.filter((t) => t.name && t.name.trim()) }, 'Tickets saved.')}
      >
        {saving ? 'Saving…' : 'Save tickets'}
      </button>
    </div>
  );
}

export function SettingsTab({ ev, setField, save, saving, statusAction, setConfirmDelete }) {
  return (
    <div>
      <div className="card">
        <h2 className="card-title">Registration window &amp; capacity</h2>
        <div className="field-row two" style={{ marginTop: 12 }}>
          <div className="field">
            <label htmlFor="e-regstart">Registration opens</label>
            <input id="e-regstart" type="datetime-local" value={datetimeInputValue(ev.registrationStart)} onChange={(e) => setField('registrationStart', e.target.value || null)} />
          </div>
          <div className="field">
            <label htmlFor="e-regend">Registration closes</label>
            <input id="e-regend" type="datetime-local" value={datetimeInputValue(ev.registrationEnd)} onChange={(e) => setField('registrationEnd', e.target.value || null)} />
          </div>
        </div>
        <div className="field">
          <label htmlFor="e-max">Maximum registrations (leave blank for no cap)</label>
          <input id="e-max" type="number" min="1" value={ev.maxRegistrations ?? ''} onChange={(e) => setField('maxRegistrations', e.target.value ? Number(e.target.value) : null)} />
        </div>
        <button
          type="button"
          className="btn btn-primary"
          disabled={saving}
          onClick={() => save({
            registrationStart: ev.registrationStart || null,
            registrationEnd: ev.registrationEnd || null,
            maxRegistrations: ev.maxRegistrations || null,
          }, 'Settings saved.')}
        >
          {saving ? 'Saving…' : 'Save settings'}
        </button>
      </div>

      <div className="card">
        <h2 className="card-title">Status actions</h2>
        <p className="card-sub">Current status: <strong>{ev.status}</strong></p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 12 }}>
          {ev.status !== 'published' && (
            <button type="button" className="btn btn-primary" disabled={saving} onClick={() => statusAction('publish', 'Event published.')}>Publish</button>
          )}
          {ev.status === 'published' && (
            <button type="button" className="btn" disabled={saving} onClick={() => statusAction('unpublish', 'Event unpublished — no longer public.')}>Unpublish</button>
          )}
          {ev.status === 'published' && (
            <button type="button" className="btn" disabled={saving} onClick={() => statusAction('close', 'Registrations closed.')}>Close registrations</button>
          )}
          {ev.status !== 'cancelled' && (
            <button type="button" className="btn btn-danger" disabled={saving} onClick={() => statusAction('cancel', 'Event cancelled.')}>Cancel event</button>
          )}
        </div>
      </div>

      <div className="card">
        <h2 className="card-title" style={{ color: 'var(--danger)' }}>Danger zone</h2>
        <p className="card-sub">Deleting an event is permanent and removes its registrations.</p>
        <button type="button" className="btn btn-danger" style={{ marginTop: 12 }} onClick={() => setConfirmDelete(true)}>
          Delete this event
        </button>
      </div>
    </div>
  );
}
