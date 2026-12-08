const express = require('express');
const mongoose = require('mongoose');
const QRCode = require('qrcode');
const Event = require('../models/Event');
const Organization = require('../models/Organization');
const Registration = require('../models/Registration');
const { ticketAvailability, reserveSeats, confirmSeats } = require('../utils/tickets');
const { isEmail, isPhone, makeRegistrationId } = require('../utils/helpers');
const { sendConfirmationEmail } = require('../utils/mailer');
const { uploadImage } = require('../middleware/upload');

const router = express.Router();

// Whether a visitor may register right now (status + dates only).
// Seat availability is NOT decided here — it is decided atomically by the
// reservation inside the transaction. A pre-check here would race: after
// the last seat is taken, later requests would see "sold out" in the
// pre-check and get a different status code than the ones that lost the
// atomic race. Sold out is always 409, from the reserve step.
function registrationOpen(event) {
  if (event.status !== 'published') return { open: false, reason: 'Registrations are not open for this event.' };
  const now = new Date();
  if (event.registrationStart && now < new Date(event.registrationStart)) {
    return { open: false, reason: 'Registrations have not started yet.' };
  }
  if (event.registrationEnd && now > new Date(event.registrationEnd)) {
    return { open: false, reason: 'Registrations have closed.' };
  }
  return { open: true };
}

// GET /api/public/events — published events for the public directory.
// Only events of active organizations, and only the fields a visitor needs.
router.get('/events', async (req, res) => {
  try {
    const activeOrgs = await Organization.find({ isActive: true }).select('_id').lean();
    const orgIds = activeOrgs.map((o) => o._id);
    const events = await Event.find({ status: 'published', org: { $in: orgIds } })
      .sort({ date: 1 })
      .select('name slug description category date startTime endTime venue mode banner logo')
      .lean();
    return res.json({ events });
  } catch (e) {
    return res.status(500).json({ error: 'Could not list events.' });
  }
});

// GET /api/public/events/:slug — full public landing page data.
// Only published and closed events have a public page: drafts, cancelled
// and unpublished events 404 (a draft must never leak before publish).
router.get('/events/:slug', async (req, res) => {
  try {
    const event = await Event.findOne({ slug: req.params.slug }).populate('org', 'name logo description isActive').lean();
    if (!event || !['published', 'closed'].includes(event.status) || event.org?.isActive === false) {
      return res.status(404).json({ error: 'Event not found.' });
    }
    const availability = await ticketAvailability(event._id);
    const open = registrationOpen(event);
    return res.json({ event, availability, registrationOpen: open });
  } catch (e) {
    return res.status(500).json({ error: 'Could not load the event.' });
  }
});

// Validate one submitted value against its form-field definition.
// Server-side only — the client's field list is never trusted.
function validateFieldValue(field, value) {
  if (field.required) {
    const empty =
      value === undefined || value === null || value === '' ||
      (Array.isArray(value) && value.length === 0) ||
      (typeof value === 'object' && !Array.isArray(value) && !value.url);
    if (empty) return `${field.label} is required.`;
  }
  if (value === undefined || value === null || value === '') return null;
  const v = field.validation || {};
  if (field.type === 'email' && !isEmail(String(value))) return `${field.label} must be a valid email address.`;
  if (field.type === 'phone' && !isPhone(String(value))) return `${field.label} must be a valid phone number.`;
  if (field.type === 'number') {
    if (Number.isNaN(Number(value))) return `${field.label} must be a number.`;
    if (v.min !== undefined && Number(value) < v.min) return `${field.label} must be at least ${v.min}.`;
    if (v.max !== undefined && Number(value) > v.max) return `${field.label} must be at most ${v.max}.`;
  }
  if (['short_text', 'long_text'].includes(field.type)) {
    if (v.minLength && String(value).length < v.minLength) return `${field.label} must be at least ${v.minLength} characters.`;
    if (v.maxLength && String(value).length > v.maxLength) return `${field.label} must be at most ${v.maxLength} characters.`;
  }
  if (v.pattern) {
    try {
      if (!new RegExp(v.pattern).test(String(value))) return `${field.label} is not in the required format.`;
    } catch (e) { /* bad pattern in the definition — ignore it */ }
  }
  if (field.type === 'date' && Number.isNaN(Date.parse(String(value)))) return `${field.label} must be a valid date.`;
  if (['dropdown', 'radio'].includes(field.type) && field.options.length && !field.options.includes(String(value))) {
    return `${field.label} has an invalid option.`;
  }
  if (field.type === 'checkbox' && Array.isArray(value)) {
    const bad = value.filter((x) => field.options.length && !field.options.includes(String(x)));
    if (bad.length) return `${field.label} has an invalid option.`;
  }
  if (field.type === 'file') {
    // File answers arrive as { url, name } (uploaded first, see below).
    if (typeof value !== 'object' || !value.url) return `${field.label} needs an uploaded file.`;
  }
  return null;
}

// POST /api/public/events/:slug/upload — upload one file for a `file` form
// field. Returns { url, name } which the client puts into the registration
// values. Keeps registration itself a single JSON request.
router.post('/events/:slug/upload', uploadImage.single('file'), async (req, res) => {
  try {
    const event = await Event.findOne({ slug: req.params.slug });
    if (!event || !['published', 'closed'].includes(event.status)) {
      return res.status(404).json({ error: 'Event not found.' });
    }
    const fieldKey = req.body.fieldKey;
    const field = event.formFields.find((f) => f.key === fieldKey && f.type === 'file');
    if (!field) return res.status(400).json({ error: 'This event has no file field with that key.' });
    if (!req.file) return res.status(400).json({ error: 'No file uploaded.' });
    // Cloudinary gives a full URL; the dev fallback gives a /uploads path.
    const url = req.file.path && req.file.path.startsWith('http') ? req.file.path : `/uploads/${req.file.filename}`;
    return res.json({ url, name: req.file.originalname });
  } catch (e) {
    return res.status(500).json({ error: 'Upload failed. Please try again.' });
  }
});

// POST /api/public/events/:slug/register — visitor registration.
//
// Concurrency-safe by construction:
//  1. Seats are reserved with ONE atomic findOneAndUpdate whose $expr guard
//     only matches while enough seats remain (see utils/tickets.js).
//  2. The reserve, the duplicate-email check, the event-cap guard, the
//     Registration insert and the reserve→sold confirm all run inside ONE
//     MongoDB transaction. If anything fails, the transaction aborts and
//     the reserved seats are released automatically.
//  3. The confirmation email is sent AFTER the transaction commits, and a
//     mail failure never fails the registration.
router.post('/events/:slug/register', async (req, res) => {
  const event = await Event.findOne({ slug: req.params.slug });
  if (!event || !['published', 'closed'].includes(event.status)) {
    return res.status(404).json({ error: 'Event not found.' });
  }
  const org = await Organization.findById(event.org).select('isActive');
  if (!org || org.isActive === false) {
    return res.status(404).json({ error: 'Event not found.' });
  }
  const availability = await ticketAvailability(event._id);
  const open = registrationOpen(event);
  if (!open.open) return res.status(403).json({ error: open.reason });

  const { ticketCategory, ticketCategoryId, quantity, values } = req.body || {};
  if ((!ticketCategory && !ticketCategoryId) || typeof values !== 'object' || values === null) {
    return res.status(400).json({ error: 'Ticket category and form values are required.' });
  }
  const qty = Math.max(1, Math.min(20, Number(quantity) || 1));
  // The client sends the category _id; accept the name as a fallback.
  const ticket = ticketCategoryId && mongoose.Types.ObjectId.isValid(ticketCategoryId)
    ? availability.tickets.find((t) => String(t._id) === String(ticketCategoryId))
    : availability.tickets.find((t) => t.name === ticketCategory);
  if (!ticket) return res.status(400).json({ error: 'Please choose a valid ticket category.' });
  if (ticket.isHidden) return res.status(400).json({ error: 'That ticket category is not available.' });
  if (qty > (ticket.maxPerOrder || 5)) {
    return res.status(400).json({ error: `You can book at most ${ticket.maxPerOrder || 5} tickets of this category at once.` });
  }
  if (ticket.saleStartsAt && new Date() < new Date(ticket.saleStartsAt)) {
    return res.status(403).json({ error: 'Ticket sales have not started for this category.' });
  }
  if (ticket.saleEndsAt && new Date() > new Date(ticket.saleEndsAt)) {
    return res.status(403).json({ error: 'Ticket sales have ended for this category.' });
  }
  // Fast-path hint only — the authoritative check is the atomic reserve
  // inside the transaction below.
  if (ticket.remaining < qty) {
    return res.status(409).json({ error: `Only ${ticket.remaining} seat(s) left in ${ticket.name}.` });
  }

  // QR code for the ticket, generated before the transaction (no DB work).
  // The ticket link MUST use the hash route (/#/) — the client is a
  // hash-routed SPA, so a plain /ticket/<id> path 404s on static hosting.
  const registrationId = makeRegistrationId();
  const baseUrl = (process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].trim().replace(/\/$/, '');
  const ticketUrl = `${baseUrl}/#/ticket/${registrationId}`;
  let qrCode = '';
  try {
    qrCode = await QRCode.toDataURL(ticketUrl, { margin: 1, width: 220 });
  } catch (e) {
    console.error('[qr] could not generate QR code:', e.message);
  }

  const session = await mongoose.startSession();
  let registration;
  try {
    await session.withTransaction(async () => {
      // 1. Atomic seat reservation — null means another request took the
      //    last seat(s) first. This runs BEFORE form validation on purpose:
      //    a sold-out event must answer 409 even if the submitted form is
      //    also invalid, and a validation failure below aborts the
      //    transaction, which releases the reservation automatically.
      const reserved = await reserveSeats(ticket._id, event._id, qty, session);
      if (!reserved) {
        const err = new Error(`The ${ticket.name} category just sold out.`);
        err.status = 409;
        throw err;
      }
      // 2. Validate every field the form defines (server-side, against the
      //    stored definitions — the client's field list is never trusted).
      const errors = [];
      const fields = [];
      for (const field of event.formFields) {
        const value = values[field.key];
        const err = validateFieldValue(field, value);
        if (err) errors.push(err);
        fields.push({ key: field.key, label: field.label, value: value ?? '' });
      }
      if (errors.length) {
        const err = new Error(errors[0]);
        err.status = 400;
        err.errors = errors;
        throw err;
      }
      const name = String(values.name || '').trim();
      const email = String(values.email || '').trim();
      const phone = String(values.phone || '').trim();
      if (!name || !email) {
        const err = new Error('Name and email are required.');
        err.status = 400;
        throw err;
      }
      // 3. One registration per email per event (free events get spammed).
      const dup = await Registration.findOne({ event: event._id, email: email.toLowerCase() }).session(session);
      if (dup) {
        const err = new Error('This email is already registered for the event.');
        err.status = 409;
        throw err;
      }
      // 4. Event-level cap, guarded atomically the same way (only when set).
      if (event.maxRegistrations) {
        const capped = await Event.findOneAndUpdate(
          {
            _id: event._id,
            $expr: { $gte: [{ $subtract: ['$maxRegistrations', '$soldCount'] }, qty] },
          },
          { $inc: { soldCount: qty } },
          { new: true, session }
        );
        if (!capped) {
          const err = new Error('This event just sold out.');
          err.status = 409;
          throw err;
        }
      } else {
        await Event.updateOne({ _id: event._id }, { $inc: { soldCount: qty } }, { session });
      }
      // 5. Create the registration, then move reserved → sold.
      [registration] = await Registration.create(
        [{
          event: event._id,
          org: event.org,
          registrationId,
          ticketCategoryId: ticket._id,
          ticketCategory: ticket.name,
          quantity: qty,
          name,
          email: email.toLowerCase(),
          phone,
          status: 'confirmed',
          fields,
          qrCode,
        }],
        { session }
      );
      await confirmSeats(ticket._id, qty, session);
    });
  } catch (e) {
    const status = e.status || 500;
    return res.status(status).json({ error: e.message || 'Registration failed. Please try again.', errors: e.errors });
  } finally {
    await session.endSession();
  }

  // Confirmation email is best-effort: a mail failure must not fail the
  // registration itself — and it must never delay the response. In
  // production with no mail provider configured, the Ethereal test-account
  // lookup can hang for minutes, which left visitors stuck on
  // "Registering..." even though their seat was already booked. So the
  // email is fire-and-forget: the 201 goes out as soon as the transaction
  // commits. NOTE: `name`/`email`/`ticket` were block-scoped inside the
  // transaction above, so read them off the saved registration.
  sendConfirmationEmail({
    to: registration.email,
    name: registration.name,
    eventName: event.name,
    registrationId: registration.registrationId,
    ticketCategory: registration.ticketCategory,
    eventDate: event.date,
    ticketUrl,
  }).catch((e) => {
    console.error('[mail] confirmation email failed:', e.message);
  });

  return res.status(201).json({
    registration: {
      registrationId: registration.registrationId,
      name: registration.name,
      email: registration.email,
      ticketCategory: registration.ticketCategory,
      quantity: registration.quantity,
      eventName: event.name,
      qrCode: registration.qrCode,
      ticketUrl,
    },
  });
});

// GET /api/public/tickets/:registrationId — public ticket lookup (QR page).
router.get('/tickets/:registrationId', async (req, res) => {
  try {
    const reg = await Registration.findOne({ registrationId: req.params.registrationId })
      .populate('event', 'name date startTime endTime venue mode banner')
      .lean();
    if (!reg) return res.status(404).json({ error: 'Ticket not found.' });
    if (reg.status === 'cancelled') {
      return res.status(410).json({ error: 'This registration was cancelled.' });
    }
    return res.json({
      ticket: {
        registrationId: reg.registrationId,
        name: reg.name,
        email: reg.email,
        ticketCategory: reg.ticketCategory,
        quantity: reg.quantity,
        status: reg.status,
        checkedInAt: reg.checkedInAt,
        qrCode: reg.qrCode,
        event: reg.event,
        registeredAt: reg.createdAt,
      },
    });
  } catch (e) {
    return res.status(500).json({ error: 'Could not load the ticket.' });
  }
});

module.exports = router;
