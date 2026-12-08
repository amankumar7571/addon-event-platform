import { useEffect, useState } from 'react';
import { orgApi, ApiError } from '../lib/api.js';
import { orgSession } from '../lib/session.js';
import { dateInputValue, fmtDate } from '../lib/utils.js';
import { Loading } from '../components/ui.jsx';
import TicketEditor from '../components/TicketEditor.jsx';
import { FieldEditor } from '../components/FieldEditor.jsx';
import PublicEventPage from '../components/PublicEventPage.jsx';

const STEPS = ['Basics', 'Date & venue', 'Tickets', 'Registration form', 'Review & publish'];
const CATEGORIES = ['Technology', 'Business', 'Education', 'Health', 'Arts & Culture', 'Sports', 'Community', 'Other'];

// 4-step wizard (+ review). Creates the draft on Step 1 submit, then PUTs
// on every step advance/back. The draft id lives in the hash
// (#/events/new/<id>) so a reload mid-wizard restores progress.
export default function EventWizard({ draftId }) {
  const token = orgSession.token;
  const [step, setStep] = useState(1);
  const [event, setEvent] = useState(null);
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(!!draftId);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);

  // Reload an in-progress draft from the API.
  useEffect(() => {
    if (!draftId) return;
    setLoading(true);
    orgApi
      .getEvent(token, draftId)
      .then((d) => {
        setEvent(d.event);
        setTickets(d.tickets || []);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [draftId, token]);

  function setField(k, v) {
    setEvent((ev) => ({ ...ev, [k]: v }));
  }

  async function saveStep(patch) {
    if (!event?._id) return null;
    setSaving(true);
    setError('');
    try {
      const res = await orgApi.updateEvent(token, event._id, patch);
      setEvent(res.event);
      if (res.tickets) setTickets(res.tickets);
      setNotice('Draft saved.');
      setTimeout(() => setNotice(''), 2500);
      return res;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save the draft.');
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function next() {
    if (step === 1) {
      if (!event) {
        // First submit: create the draft.
        if (!draftName.trim()) { setError('Give your event a name to continue.'); return; }
        if (!draftDate) { setError('Pick a date for your event.'); return; }
        setSaving(true);
        setError('');
        try {
          const res = await orgApi.createEvent(token, {
            name: draftName.trim(),
            description: draftDesc.trim(),
            category: draftCategory,
            mode: draftMode,
            date: draftDate,
          });
          setEvent(res.event);
          setTickets(res.tickets || []);
          window.location.hash = `#/events/new/${res.event._id}`;
          setStep(2);
        } catch (e) {
          setError(e instanceof ApiError ? e.message : 'Could not create the event.');
        } finally {
          setSaving(false);
        }
        return;
      }
      const res = await saveStep({
        name: event.name, description: event.description, category: event.category, mode: event.mode,
      });
      if (res) setStep(2);
      return;
    }
    if (step === 2) {
      if (!event.date) { setError('Pick a date for your event.'); return; }
      const res = await saveStep({
        date: event.date, startTime: event.startTime, endTime: event.endTime,
        venue: event.venue, mode: event.mode,
        organizerName: event.organizerName, organizerEmail: event.organizerEmail, organizerPhone: event.organizerPhone,
      });
      if (res) setStep(3);
      return;
    }
    if (step === 3) {
      const valid = tickets.filter((t) => t.name && t.name.trim());
      if (valid.length === 0) { setError('Add at least one ticket category with a name.'); return; }
      const res = await saveStep({ tickets: valid });
      if (res) setStep(4);
      return;
    }
    if (step === 4) {
      const valid = (event.formFields || []).filter((f) => f.label && f.label.trim() && f.key);
      const res = await saveStep({ formFields: valid });
      if (res) setStep(5);
      return;
    }
  }

  async function back() {
    if (step === 2) {
      await saveStep({ name: event.name, description: event.description, category: event.category, mode: event.mode });
    } else if (step === 3) {
      await saveStep({ date: event.date, startTime: event.startTime, endTime: event.endTime, venue: event.venue, mode: event.mode });
    } else if (step === 4) {
      await saveStep({ tickets: tickets.filter((t) => t.name && t.name.trim()) });
    } else if (step === 5) {
      await saveStep({ formFields: (event.formFields || []).filter((f) => f.label && f.label.trim()) });
    }
    setStep((s) => Math.max(1, s - 1));
  }

  async function publish() {
    setSaving(true);
    setError('');
    try {
      await orgApi.publish(token, event._id);
      window.location.hash = `#/events/${event._id}/manage`;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not publish the event.');
    } finally {
      setSaving(false);
    }
  }

  // Step-1 form state (used before the draft exists).
  const [draftName, setDraftName] = useState('');
  const [draftDesc, setDraftDesc] = useState('');
  const [draftCategory, setDraftCategory] = useState('Technology');
  const [draftMode, setDraftMode] = useState('offline');
  const [draftDate, setDraftDate] = useState('');

  if (loading) return <div className="container"><Loading label="Loading your draft…" /></div>;
  if (error && !event && draftId) {
    return (
      <div className="container page">
        <div className="alert alert-error">{error}</div>
        <a className="btn" href="#/dashboard">Back to dashboard</a>
      </div>
    );
  }

  const ev = event || {};
  const previewAvailability = {
    tickets: tickets.map((t) => ({ ...t, remaining: (t.quantity || 0) - (t.soldCount || 0) })),
    totalRegistered: 0,
  };

  return (
    <div className="container page">
      <div className="page-head">
        <div className="eyebrow">New event</div>
        <h1>{event ? event.name : 'Create an event'}</h1>
        <p className="lede">Your draft saves automatically as you move through the steps — you can leave and come back.</p>
      </div>

      <div className="steps" role="list">
        {STEPS.map((label, i) => (
          <div key={label} className={`step ${step === i + 1 ? 'active' : ''} ${step > i + 1 ? 'done' : ''}`} role="listitem">
            <span className="step-num">{step > i + 1 ? '✓' : i + 1}</span>
            <span className="step-label">{label}</span>
          </div>
        ))}
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      {step === 1 && (
        <div className="card">
          <h2 className="card-title">The basics</h2>
          <p className="card-sub">Name it, describe it, pick a category. You can polish everything later.</p>
          <div style={{ marginTop: 16 }}>
            <div className="field">
              <label htmlFor="w-name">Event name *</label>
              <input id="w-name" type="text" value={event ? ev.name || '' : draftName}
                onChange={(e) => (event ? setField('name', e.target.value) : setDraftName(e.target.value))}
                placeholder="e.g. TechFest 2027" />
            </div>
            <div className="field">
              <label htmlFor="w-desc">Description</label>
              <textarea id="w-desc" value={event ? ev.description || '' : draftDesc}
                onChange={(e) => (event ? setField('description', e.target.value) : setDraftDesc(e.target.value))}
                placeholder="What is this event about? Who should come?" />
            </div>
            <div className="field-row two">
              <div className="field">
                <label htmlFor="w-cat">Category</label>
                <select id="w-cat" value={event ? ev.category || 'Technology' : draftCategory}
                  onChange={(e) => (event ? setField('category', e.target.value) : setDraftCategory(e.target.value))}>
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="w-mode">Mode</label>
                <select id="w-mode" value={event ? ev.mode || 'offline' : draftMode}
                  onChange={(e) => (event ? setField('mode', e.target.value) : setDraftMode(e.target.value))}>
                  <option value="offline">In person</option>
                  <option value="online">Online</option>
                  <option value="hybrid">Hybrid</option>
                </select>
              </div>
            </div>
            {!event && (
              <div className="field">
                <label htmlFor="w-date">Date *</label>
                <input id="w-date" type="date" value={draftDate} onChange={(e) => setDraftDate(e.target.value)} />
                <p className="hint">You&rsquo;ll set times and venue on the next step.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {step === 2 && event && (
        <div className="card">
          <h2 className="card-title">When &amp; where</h2>
          <div className="field-row two" style={{ marginTop: 16 }}>
            <div className="field">
              <label htmlFor="w-date2">Date *</label>
              <input id="w-date2" type="date" value={dateInputValue(ev.date)} onChange={(e) => setField('date', e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="w-mode2">Mode</label>
              <select id="w-mode2" value={ev.mode || 'offline'} onChange={(e) => setField('mode', e.target.value)}>
                <option value="offline">In person</option>
                <option value="online">Online</option>
                <option value="hybrid">Hybrid</option>
              </select>
            </div>
          </div>
          <div className="field-row two">
            <div className="field">
              <label htmlFor="w-start">Start time</label>
              <input id="w-start" type="time" value={ev.startTime || ''} onChange={(e) => setField('startTime', e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="w-end">End time</label>
              <input id="w-end" type="time" value={ev.endTime || ''} onChange={(e) => setField('endTime', e.target.value)} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="w-venue">{ev.mode === 'online' ? 'Online link / platform' : 'Venue'}</label>
            <input id="w-venue" type="text" value={ev.venue || ''} onChange={(e) => setField('venue', e.target.value)}
              placeholder={ev.mode === 'online' ? 'e.g. Zoom link, YouTube Live' : 'e.g. KIET Auditorium, Ghaziabad'} />
          </div>
          <div className="field-row three">
            <div className="field">
              <label htmlFor="w-org">Organiser name</label>
              <input id="w-org" type="text" value={ev.organizerName || ''} onChange={(e) => setField('organizerName', e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="w-orgemail">Organiser email</label>
              <input id="w-orgemail" type="email" value={ev.organizerEmail || ''} onChange={(e) => setField('organizerEmail', e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="w-orgphone">Organiser phone</label>
              <input id="w-orgphone" type="tel" value={ev.organizerPhone || ''} onChange={(e) => setField('organizerPhone', e.target.value)} />
            </div>
          </div>
        </div>
      )}

      {step === 3 && event && (
        <div className="card">
          <h2 className="card-title">Tickets</h2>
          <p className="card-sub">Add the ticket categories people can register for. All tickets are free on this platform.</p>
          <div style={{ marginTop: 16 }}>
            <TicketEditor tickets={tickets} onChange={setTickets} />
          </div>
        </div>
      )}

      {step === 4 && event && (
        <div className="card">
          <h2 className="card-title">Registration form</h2>
          <p className="card-sub">These are the fields every registrant fills in. Name, email and phone are there by default.</p>
          <div style={{ marginTop: 16 }}>
            <FieldEditor fields={ev.formFields || []} onChange={(fields) => setField('formFields', fields)} />
          </div>
        </div>
      )}

      {step === 5 && event && (
        <div>
          <div className="card" style={{ marginBottom: 16 }}>
            <h2 className="card-title">Review</h2>
            <dl className="kv">
              <dt>Name</dt><dd>{ev.name}</dd>
              <dt>Date</dt><dd>{fmtDate(ev.date)}{ev.startTime ? ` · ${ev.startTime}` : ''}{ev.endTime ? ` – ${ev.endTime}` : ''}</dd>
              <dt>Venue</dt><dd>{ev.venue || '—'}</dd>
              <dt>Mode</dt><dd>{ev.mode}</dd>
              <dt>Category</dt><dd>{ev.category || '—'}</dd>
              <dt>Tickets</dt><dd>{tickets.map((t) => `${t.name} (${t.quantity} seats)`).join(', ') || 'None'}</dd>
              <dt>Form fields</dt><dd>{(ev.formFields || []).map((f) => f.label).join(', ') || 'None'}</dd>
            </dl>
            <div style={{ display: 'flex', gap: 10, marginTop: 16, flexWrap: 'wrap' }}>
              <a className="btn" href={`#/event/${ev.slug}`} target="_blank" rel="noreferrer">Open public link (draft — not visible to others)</a>
              <button type="button" className="btn btn-primary" disabled={saving} onClick={publish}>
                {saving ? 'Publishing…' : 'Publish event'}
              </button>
            </div>
            <p className="hint" style={{ marginTop: 10 }}>
              Publishing makes the event appear on the home page and opens registrations. You can still edit it afterwards.
            </p>
          </div>
          <h3 style={{ margin: '20px 0 8px' }}>Live preview</h3>
          <div className="preview-frame">
            <PublicEventPage event={ev} availability={previewAvailability} preview />
          </div>
        </div>
      )}

      <div className="wizard-actions">
        <div>
          {step > 1 && (
            <button type="button" className="btn" disabled={saving} onClick={back}>← Back</button>
          )}
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <a className="btn btn-ghost" href="#/dashboard">Save &amp; exit</a>
          {step < 5 && (
            <button type="button" className="btn btn-primary" disabled={saving} onClick={next}>
              {saving ? 'Saving…' : step === 1 && !event ? 'Create draft & continue' : 'Save & continue →'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
