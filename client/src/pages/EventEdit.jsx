import { useEffect, useState } from 'react';
import { orgApi, ApiError } from '../lib/api.js';
import { orgSession } from '../lib/session.js';
import { Loading, ConfirmDialog } from '../components/ui.jsx';
import { DetailsTab, LandingTab, FormTab, TicketsTab, SettingsTab } from '../components/EventEditTabs.jsx';

const TABS = ['Details', 'Landing page', 'Form', 'Tickets', 'Settings'];

// Event editor: Details / Landing page / Form / Tickets / Settings.
// Owns the event draft, the save/upload/status actions and the tab state;
// the tab panels live in components/EventEditTabs.jsx. The Landing tab
// renders the same PublicEventPage used by the public route, fed with the
// unsaved draft — no API call until Save.
export default function EventEdit({ eventId }) {
  const token = orgSession.token;
  const [tab, setTab] = useState('Details');
  const [event, setEvent] = useState(null);
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [previewWidth, setPreviewWidth] = useState('desktop');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [bannerUrl, setBannerUrl] = useState('');
  const [logoUrl, setLogoUrl] = useState('');

  useEffect(() => {
    orgApi
      .getEvent(token, eventId)
      .then((d) => {
        setEvent(d.event);
        setTickets(d.tickets || []);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [eventId, token]);

  function setField(k, v) {
    setEvent((ev) => ({ ...ev, [k]: v }));
  }
  function setTheme(patch) {
    setEvent((ev) => ({ ...ev, theme: { ...(ev.theme || {}), ...patch } }));
  }
  function flash(msg) {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3000);
  }

  async function save(patch, label = 'Saved.') {
    setSaving(true);
    setError('');
    try {
      const res = await orgApi.updateEvent(token, eventId, patch);
      setEvent(res.event);
      if (res.tickets) setTickets(res.tickets);
      flash(label);
      return res;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save changes.');
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function upload(kind, file) {
    if (!file) return;
    setSaving(true);
    setError('');
    try {
      const res = kind === 'banner'
        ? await orgApi.uploadBanner(token, eventId, file)
        : await orgApi.uploadLogo(token, eventId, file);
      setEvent(res.event);
      flash(kind === 'banner' ? 'Banner uploaded.' : 'Logo uploaded.');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Upload failed.');
    } finally {
      setSaving(false);
    }
  }

  // Paste a banner/logo URL: the API accepts banner/logo as URL strings on
  // PUT (up to 1000 chars), so a pasted URL is saved, then re-fetched and
  // verified against the server before confirming.
  async function pasteImage(kind, url) {
    if (!url.trim()) return;
    setSaving(true);
    setError('');
    try {
      await orgApi.updateEvent(token, eventId, { [kind]: url.trim() });
      const fresh = await orgApi.getEvent(token, eventId);
      setEvent(fresh.event);
      if (fresh.event[kind] === url.trim()) {
        flash(`${kind === 'banner' ? 'Banner' : 'Logo'} URL saved.`);
      } else {
        setError(
          `This server build only accepts ${kind === 'banner' ? 'banners' : 'logos'} as file uploads — the pasted URL was not saved. Please use the file picker above.`
        );
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save the image URL.');
    } finally {
      setSaving(false);
    }
  }

  async function statusAction(action, label) {
    setSaving(true);
    setError('');
    try {
      const fn = { publish: orgApi.publish, unpublish: orgApi.unpublish, close: orgApi.close, cancel: orgApi.cancel }[action];
      const res = await fn(token, eventId);
      setEvent(res.event);
      flash(label);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Action failed.');
    } finally {
      setSaving(false);
    }
  }

  async function deleteEvent() {
    setSaving(true);
    try {
      await orgApi.deleteEvent(token, eventId);
      window.location.hash = '#/dashboard';
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not delete the event.');
      setSaving(false);
      setConfirmDelete(false);
    }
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

  const ev = event;
  const previewAvailability = {
    tickets: tickets.map((t) => ({ ...t, remaining: t.remaining ?? (t.quantity || 0) - (t.soldCount || 0) })),
    totalRegistered: ev.soldCount || 0,
  };

  return (
    <div className="container-wide page">
      <div className="page-head" style={{ display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div>
          <div className="eyebrow">Edit event</div>
          <h1>{ev.name}</h1>
          <p className="lede">
            Status: <strong>{ev.status}</strong> · <a href={`#/event/${ev.slug}`} target="_blank" rel="noreferrer">View public page →</a>
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <a className="btn" href={`#/events/${eventId}/manage`}>Manage registrations</a>
          <a className="btn" href="#/dashboard">Dashboard</a>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t} type="button" role="tab" className={`tab ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>

      {tab === 'Details' && (
        <DetailsTab ev={ev} setField={setField} save={save} saving={saving} />
      )}

      {tab === 'Landing page' && (
        <LandingTab
          ev={ev} setField={setField} setTheme={setTheme} save={save} saving={saving}
          upload={upload} pasteImage={pasteImage}
          bannerUrl={bannerUrl} setBannerUrl={setBannerUrl}
          logoUrl={logoUrl} setLogoUrl={setLogoUrl}
          showPreview={showPreview} setShowPreview={setShowPreview}
          previewWidth={previewWidth} setPreviewWidth={setPreviewWidth}
          previewAvailability={previewAvailability}
        />
      )}

      {tab === 'Form' && (
        <FormTab ev={ev} setField={setField} save={save} saving={saving} />
      )}

      {tab === 'Tickets' && (
        <TicketsTab tickets={tickets} setTickets={setTickets} save={save} saving={saving} />
      )}

      {tab === 'Settings' && (
        <SettingsTab ev={ev} setField={setField} save={save} saving={saving} statusAction={statusAction} setConfirmDelete={setConfirmDelete} />
      )}

      {confirmDelete && (
        <ConfirmDialog
          title="Delete this event?"
          message={`“${ev.name}” and all of its registrations will be permanently deleted. This cannot be undone.`}
          confirmLabel="Delete forever"
          busy={saving}
          onConfirm={deleteEvent}
          onCancel={() => setConfirmDelete(false)}
        />
      )}
    </div>
  );
}
