import { useMemo, useState } from 'react';
import { publicApi, ApiError } from '../lib/api.js';
import { fmtPrice } from '../lib/utils.js';
import { validateFormValues } from './DynamicForm.jsx';
import SectionRenderer from './SectionRenderer.jsx';
import PublicEventHero from './PublicEventHero.jsx';
import TicketList from './TicketList.jsx';
import RegistrationForm from './RegistrationForm.jsx';

// Shared by the public route (#/event/:slug) and the landing-page builder
// preview. In preview mode `preview` is true: registration is disabled and
// no API calls are made — the draft event object is rendered as-is.
//
// Sold-out handling (display only): when the event cap is reached or every
// ticket category is sold out, the page shows a sold-out banner and the
// registration form is never rendered — a visitor cannot open a form that
// can only fail on submit. The server's atomic 409 guard stays the true
// enforcement; this is just the honest UI on top of already-fetched data.
export default function PublicEventPage({
  event,
  availability,
  registrationOpen,
  preview = false,
  onRegistered,
}) {
  const theme = event.theme || {};
  const template = theme.template || 'classic';
  const tickets = (availability?.tickets || []).filter((t) => !t.isHidden);
  const totalRegistered = availability?.totalRegistered ?? event.soldCount ?? 0;
  const [selectedTicketId, setSelectedTicketId] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [values, setValues] = useState({});
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [uploadingKey, setUploadingKey] = useState(null);
  const [showForm, setShowForm] = useState(false);

  const selectedTicket = useMemo(
    () => tickets.find((t) => t._id === selectedTicketId) || null,
    [tickets, selectedTicketId]
  );
  const maxQty = selectedTicket
    ? Math.min(selectedTicket.maxPerOrder || 5, Math.max(selectedTicket.remaining ?? 0, 0))
    : 1;
  const open = preview ? false : registrationOpen?.open !== false;
  const openReason = registrationOpen?.reason || '';
  // Event-level cap: seats left across the whole event (null = no cap set).
  const seatsLeft = event.maxRegistrations != null
    ? Math.max(event.maxRegistrations - totalRegistered, 0)
    : null;
  const capReached = seatsLeft !== null && seatsLeft <= 0;
  const allTicketsSoldOut = tickets.length > 0 && tickets.every((t) => (t.remaining ?? 0) <= 0);
  const eventSoldOut = allTicketsSoldOut || capReached;
  const canRegister = !preview && open && !eventSoldOut && event.status === 'published';

  const sections = [...(event.sections || [])]
    .filter((s) => s.visible)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  const style = {
    '--pub-primary': theme.primaryColor || '#e11d48',
    '--pub-bg': theme.backgroundColor || '#ffffff',
    backgroundColor: theme.backgroundColor || '#ffffff',
    fontFamily: theme.fontFamily || undefined,
  };

  function scrollToRegister() {
    setShowForm(true);
    setTimeout(() => {
      document.getElementById('register-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!selectedTicket) {
      setFormError('Please choose a ticket category first.');
      return;
    }
    const errs = validateFormValues(event.formFields || [], values);
    setErrors(errs);
    if (Object.keys(errs).length) {
      setFormError('Please fix the highlighted fields.');
      return;
    }
    setFormError('');
    setSubmitting(true);
    try {
      const res = await publicApi.register(event.slug, {
        ticketCategoryId: selectedTicket._id,
        quantity,
        values,
      });
      if (onRegistered) onRegistered(res.registration);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Registration failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  const videoId = youtubeId(event.videoUrl);

  return (
    <div className={`pub tpl-${template}`} style={style}>
      {preview && (
        <div className="alert alert-warn" style={{ margin: 0, borderRadius: 0, textAlign: 'center' }}>
          Preview — this is how your draft page will look. Registration is disabled in preview.
        </div>
      )}
      <PublicEventHero
        event={event}
        totalRegistered={totalRegistered}
        seatsLeft={seatsLeft}
        eventSoldOut={eventSoldOut}
      />

      {videoId && (
        <section className="pub-section">
          <h2>Watch</h2>
          <div style={{ position: 'relative', paddingBottom: '56.25%', height: 0 }}>
            <iframe
              title="Event video"
              src={`https://www.youtube.com/embed/${videoId}`}
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0, borderRadius: 12 }}
              allowFullScreen
            />
          </div>
        </section>
      )}

      {sections.map((s) => (
        <SectionRenderer key={s._id || s.title} section={s} event={event} />
      ))}

      <TicketList
        tickets={tickets}
        selectedTicketId={selectedTicketId}
        onSelect={(id) => { setSelectedTicketId(id); setQuantity(1); }}
        preview={preview}
        open={open}
        openReason={openReason}
        eventStatus={event.status}
        eventSoldOut={eventSoldOut}
        capReached={capReached}
      />

      {canRegister && selectedTicket && !showForm && (
        <div className="pub-cta">
          <div className="pub-cta-inner">
            <div>
              <strong>{selectedTicket.name}</strong> · {fmtPrice(selectedTicket.price)} × {quantity}
            </div>
            <button type="button" className="btn btn-primary" onClick={scrollToRegister}>
              Register now
            </button>
          </div>
        </div>
      )}

      {canRegister && showForm && (
        <RegistrationForm
          event={event}
          selectedTicket={selectedTicket}
          quantity={quantity}
          setQuantity={setQuantity}
          maxQty={maxQty}
          values={values}
          setValues={setValues}
          errors={errors}
          formError={formError}
          submitting={submitting}
          uploadingKey={uploadingKey}
          onUploading={(key, on) => setUploadingKey(on ? key : null)}
          onSubmit={handleSubmit}
        />
      )}

      {preview && (
        <section className="pub-section">
          <div className="alert alert-info" style={{ marginBottom: 0 }}>
            Preview mode — pick a ticket above to see the layout; the registration form is disabled here.
          </div>
        </section>
      )}
    </div>
  );
}

function youtubeId(url) {
  if (!url) return '';
  const m = String(url).match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/);
  return m ? m[1] : '';
}
