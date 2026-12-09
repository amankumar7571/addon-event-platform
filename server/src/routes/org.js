const express = require('express');
const mongoose = require('mongoose');
const Event = require('../models/Event');
const Registration = require('../models/Registration');
const TicketCategory = require('../models/TicketCategory');
const { authOrg } = require('../middleware/auth');
const { uploadImage } = require('../middleware/upload');
const { slugify, isEmail } = require('../utils/helpers');
const { defaultSections, defaultFormFields, defaultTickets } = require('../utils/defaults');
const {
  ticketAvailability,
  listTicketCategories,
  syncTicketCategories,
  releaseSeats,
} = require('../utils/tickets');

const router = express.Router();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

// Unique slug: techfest-2027, techfest-2027-2, ...
async function uniqueSlug(name) {
  const base = slugify(name) || 'event';
  let slug = base;
  let n = 2;
  while (await Event.findOne({ slug })) {
    slug = `${base}-${n}`;
    n += 1;
  }
  return slug;
}

// Load an event that belongs to the signed-in org, or 404. This is the
// server-side isolation: an org can never touch another org's event,
// even if it guesses the id. A malformed id is a 400, not a 500 —
// Mongoose would throw a CastError on it, so reject it up front.
async function loadOwnEvent(req, res) {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    res.status(400).json({ error: 'Invalid event id.' });
    return null;
  }
  const event = await Event.findOne({ _id: req.params.id, org: req.orgId });
  if (!event) {
    res.status(404).json({ error: 'Event not found.' });
    return null;
  }
  return event;
}

// Whether a visitor may register right now (status + dates + seats).
function registrationOpen(event, availability) {
  if (event.status !== 'published') return { open: false, reason: 'Registrations are not open for this event.' };
  const now = new Date();
  if (event.registrationStart && now < new Date(event.registrationStart)) {
    return { open: false, reason: 'Registrations have not started yet.' };
  }
  if (event.registrationEnd && now > new Date(event.registrationEnd)) {
    return { open: false, reason: 'Registrations have closed.' };
  }
  if (event.maxRegistrations && event.soldCount >= event.maxRegistrations) {
    return { open: false, reason: 'This event is sold out.' };
  }
  return { open: true };
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

// GET /api/org/dashboard — totals, upcoming/past events, recent registrations.
router.get('/dashboard', authOrg, async (req, res) => {
  try {
    const orgId = new mongoose.Types.ObjectId(req.orgId);
    const now = new Date();
    const [totalEvents, events] = await Promise.all([
      Event.countDocuments({ org: orgId }),
      Event.find({ org: orgId }).sort({ date: 1 }).lean(),
    ]);
    const activeEvents = events.filter((e) => e.status === 'published' && new Date(e.date) >= now).length;
    const totalRegistrations = await Registration.countDocuments({ org: orgId, status: 'confirmed' });
    const upcoming = events.filter((e) => new Date(e.date) >= now && e.status !== 'cancelled').slice(0, 5);
    const past = events.filter((e) => new Date(e.date) < now).slice(0, 5);
    const recent = await Registration.find({ org: orgId })
      .sort({ createdAt: -1 })
      .limit(8)
      .populate('event', 'name slug')
      .lean();
    return res.json({
      stats: { totalEvents, activeEvents, totalRegistrations },
      upcoming,
      past,
      recentRegistrations: recent,
    });
  } catch (e) {
    return res.status(500).json({ error: 'Could not load the dashboard.' });
  }
});

// ---------------------------------------------------------------------------
// Events CRUD
// ---------------------------------------------------------------------------

// GET /api/org/events — own events, newest first. ?status=published filters.
router.get('/events', authOrg, async (req, res) => {
  try {
    const filter = { org: req.orgId };
    if (req.query.status) filter.status = req.query.status;
    const events = await Event.find(filter).sort({ createdAt: -1 }).lean();
    // Attach registration counts so the list can show seats at a glance.
    const counts = await Registration.aggregate([
      { $match: { org: new mongoose.Types.ObjectId(req.orgId), status: 'confirmed' } },
      { $group: { _id: '$event', count: { $sum: '$quantity' } } },
    ]);
    const byEvent = Object.fromEntries(counts.map((c) => [String(c._id), c.count]));
    return res.json({
      events: events.map((e) => ({ ...e, registrationsCount: byEvent[String(e._id)] || 0 })),
    });
  } catch (e) {
    return res.status(500).json({ error: 'Could not list events.' });
  }
});

// POST /api/org/events — create. Starts as a draft with default landing
// sections, form fields and one General ticket; the builder edits them.
router.post('/events', authOrg, async (req, res) => {
  try {
    const b = req.body;
    if (!b.name || !b.date) return res.status(400).json({ error: 'Event name and date are required.' });
    if (b.organizerEmail && !isEmail(b.organizerEmail)) {
      return res.status(400).json({ error: 'Please enter a valid organizer email.' });
    }
    const slug = await uniqueSlug(b.name);
    const event = await Event.create({
      org: req.orgId,
      name: b.name.trim(),
      slug,
      description: (b.description || '').trim(),
      category: (b.category || 'General').trim(),
      date: new Date(b.date),
      startTime: b.startTime || '',
      endTime: b.endTime || '',
      venue: (b.venue || '').trim(),
      mode: ['online', 'offline', 'hybrid'].includes(b.mode) ? b.mode : 'offline',
      organizerName: (b.organizerName || '').trim(),
      organizerEmail: (b.organizerEmail || '').trim(),
      organizerPhone: (b.organizerPhone || '').trim(),
      contactInfo: (b.contactInfo || '').trim(),
      videoUrl: (b.videoUrl || '').trim(),
      registrationStart: b.registrationStart ? new Date(b.registrationStart) : undefined,
      registrationEnd: b.registrationEnd ? new Date(b.registrationEnd) : undefined,
      maxRegistrations: b.maxRegistrations ? Number(b.maxRegistrations) : undefined,
      sections: defaultSections(b.name.trim()),
      formFields: defaultFormFields(),
    });
    const tickets = await TicketCategory.insertMany(
      defaultTickets().map((t) => ({ ...t, event: event._id, org: req.orgId }))
    );
    return res.status(201).json({ event: event.toObject(), tickets });
  } catch (e) {
    return res.status(500).json({ error: 'Could not create the event.' });
  }
});

// GET /api/org/events/:id — one own event, with ticket categories and availability.
router.get('/events/:id', authOrg, async (req, res) => {
  try {
    const event = await loadOwnEvent(req, res);
    if (!event) return;
    const availability = await ticketAvailability(event._id);
    return res.json({ event, tickets: availability.tickets, availability });
  } catch (e) {
    return res.status(500).json({ error: 'Could not load the event.' });
  }
});

// PUT /api/org/events/:id — edit details, theme, sections, form fields,
// tickets, registration window. Unknown fields are ignored.
// The builder gives brand-new fields/sections client-made ids like
// "new-x7f2". Mongoose would throw a CastError trying to store those as
// ObjectIds, so drop any _id that is not a valid ObjectId — Mongoose then
// generates a real one for the new subdocument.
function stripTempIds(list) {
  if (!Array.isArray(list)) return list;
  return list.map((item) => {
    if (!item || typeof item !== 'object') return item;
    const { _id, ...rest } = item;
    return mongoose.Types.ObjectId.isValid(_id) ? item : rest;
  });
}

router.put('/events/:id', authOrg, async (req, res) => {
  try {
    const event = await loadOwnEvent(req, res);
    if (!event) return;
    const b = req.body;
    // New builder items carry "new-..." ids — strip them before Mongoose
    // tries to cast them (see stripTempIds).
    if (b.sections) b.sections = stripTempIds(b.sections);
    if (b.formFields) b.formFields = stripTempIds(b.formFields);
    const allowed = [
      'name', 'description', 'category', 'date', 'startTime', 'endTime', 'venue',
      'mode', 'organizerName', 'organizerEmail', 'organizerPhone', 'contactInfo',
      'videoUrl', 'banner', 'logo', 'registrationStart', 'registrationEnd', 'maxRegistrations',
      'theme', 'sections', 'formFields',
    ];
    for (const key of allowed) {
      if (b[key] === undefined) continue;
      if (key === 'date' || key === 'registrationStart' || key === 'registrationEnd') {
        event[key] = b[key] ? new Date(b[key]) : undefined;
      } else if (key === 'maxRegistrations') {
        event[key] = b[key] ? Number(b[key]) : undefined;
      } else if (key === 'banner' || key === 'logo') {
        // Paste-URL path (file uploads go through /banner and /logo): cap
        // the length so a pasted value cannot bloat the document.
        event[key] = String(b[key]).trim().slice(0, 1000);
      } else if (key === 'theme') {
        // Merge, don't replace: a partial theme update must not wipe the
        // other theme fields (secondary/background colors, font).
        event.theme = { ...event.theme.toObject(), ...b.theme };
      } else {
        event[key] = b[key];
      }
    }
    if (b.name && b.name.trim() !== event.name) {
      // Renaming does not change the public slug (old links keep working).
    }
    await event.save();
    // Ticket categories are synced in their own collection (atomic counters).
    let tickets;
    if (b.tickets !== undefined) {
      try {
        tickets = await syncTicketCategories(event, req.orgId, b.tickets);
      } catch (e) {
        return res.status(e.status || 500).json({ error: e.message || 'Could not update ticket categories.' });
      }
    } else {
      tickets = await listTicketCategories(event._id);
    }
    return res.json({ event, tickets });
  } catch (e) {
    return res.status(500).json({ error: 'Could not update the event.' });
  }
});

// DELETE /api/org/events/:id — deletes the event, its tickets and registrations.
router.delete('/events/:id', authOrg, async (req, res) => {
  try {
    const event = await loadOwnEvent(req, res);
    if (!event) return;
    await Registration.deleteMany({ event: event._id });
    await TicketCategory.deleteMany({ event: event._id });
    await event.deleteOne();
    return res.json({ ok: true });
  } catch (e) {
    return res.status(500).json({ error: 'Could not delete the event.' });
  }
});

// POST /api/org/events/:id/publish | /unpublish | /close — status changes.
router.post('/events/:id/:action(publish|unpublish|close)', authOrg, async (req, res) => {
  try {
    const event = await loadOwnEvent(req, res);
    if (!event) return;
    if (req.params.action === 'publish') {
      // Publish checklist: block only on hard errors, warn on soft ones.
      const cats = await TicketCategory.find({ event: event._id, isHidden: false });
      if (!cats.length) {
        return res.status(400).json({ error: 'Add at least one ticket category before publishing.' });
      }
    }
    const map = { publish: 'published', unpublish: 'unpublished', close: 'closed' };
    event.status = map[req.params.action];
    await event.save();
    return res.json({ event });
  } catch (e) {
    return res.status(500).json({ error: 'Could not change the event status.' });
  }
});

// POST /api/org/events/:id/cancel — mark cancelled (keeps the record).
router.post('/events/:id/cancel', authOrg, async (req, res) => {
  try {
    const event = await loadOwnEvent(req, res);
    if (!event) return;
    event.status = 'cancelled';
    await event.save();
    return res.json({ event });
  } catch (e) {
    return res.status(500).json({ error: 'Could not cancel the event.' });
  }
});

// POST /api/org/events/:id/banner and /logo — image uploads (Cloudinary when
// configured, otherwise a pasted image URL via the PUT endpoint).
router.post('/events/:id/banner', authOrg, uploadImage.single('banner'), async (req, res) => {
  try {
    const event = await loadOwnEvent(req, res);
    if (!event) return;
    if (!req.file) return res.status(400).json({ error: 'No image uploaded.' });
    event.banner = req.file.path && req.file.path.startsWith('http') ? req.file.path : `/uploads/${req.file.filename}`;
    await event.save();
    return res.json({ event });
  } catch (e) {
    return res.status(500).json({ error: 'Could not upload the banner.' });
  }
});

router.post('/events/:id/logo', authOrg, uploadImage.single('logo'), async (req, res) => {
  try {
    const event = await loadOwnEvent(req, res);
    if (!event) return;
    if (!req.file) return res.status(400).json({ error: 'No image uploaded.' });
    event.logo = req.file.path && req.file.path.startsWith('http') ? req.file.path : `/uploads/${req.file.filename}`;
    await event.save();
    return res.json({ event });
  } catch (e) {
    return res.status(500).json({ error: 'Could not upload the logo.' });
  }
});

// ---------------------------------------------------------------------------
// Registrations (org side)
// ---------------------------------------------------------------------------

// GET /api/org/events/:id/registrations — search by name/email/phone,
// filter by ticket category and registration date, paginated.
router.get('/events/:id/registrations', authOrg, async (req, res) => {
  try {
    const event = await loadOwnEvent(req, res);
    if (!event) return;
    const filter = { event: event._id };
    if (req.query.category) filter.ticketCategory = req.query.category;
    if (req.query.status) filter.status = req.query.status;
    if (req.query.q) {
      const q = String(req.query.q).trim();
      filter.$or = [
        { name: new RegExp(q, 'i') },
        { email: new RegExp(q, 'i') },
        { phone: new RegExp(q, 'i') },
      ];
    }
    if (req.query.date) {
      const start = new Date(req.query.date);
      const end = new Date(start);
      end.setDate(end.getDate() + 1);
      filter.createdAt = { $gte: start, $lt: end };
    }
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 50)));
    const [regs, total] = await Promise.all([
      Registration.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Registration.countDocuments(filter),
    ]);
    const availability = await ticketAvailability(event._id);
    return res.json({ registrations: regs, total, page, pages: Math.ceil(total / limit), availability });
  } catch (e) {
    return res.status(500).json({ error: 'Could not list registrations.' });
  }
});

// GET /api/org/events/:id/stats — registrations over time (per day) for the
// dashboard chart, plus per-category totals.
router.get('/events/:id/stats', authOrg, async (req, res) => {
  try {
    const event = await loadOwnEvent(req, res);
    if (!event) return;
    const perDay = await Registration.aggregate([
      { $match: { event: event._id, status: 'confirmed' } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: '$quantity' } } },
      { $sort: { _id: 1 } },
    ]);
    const perCategory = await Registration.aggregate([
      { $match: { event: event._id, status: 'confirmed' } },
      { $group: { _id: '$ticketCategory', count: { $sum: '$quantity' } } },
    ]);
    const availability = await ticketAvailability(event._id);
    return res.json({
      perDay: perDay.map((d) => ({ date: d._id, count: d.count })),
      perCategory: perCategory.map((d) => ({ category: d._id, count: d.count })),
      availability,
    });
  } catch (e) {
    return res.status(500).json({ error: 'Could not load event stats.' });
  }
});

// POST /api/org/events/:id/registrations/:regId/check-in — mark checked in
// (QR scan at the venue). Idempotent: checking in twice keeps the first time.
router.post('/events/:id/registrations/:regId/check-in', authOrg, async (req, res) => {
  try {
    const event = await loadOwnEvent(req, res);
    if (!event) return;
    const reg = await Registration.findOne({ _id: req.params.regId, event: event._id });
    if (!reg) return res.status(404).json({ error: 'Registration not found.' });
    if (reg.status === 'cancelled') return res.status(400).json({ error: 'This registration was cancelled.' });
    if (!reg.checkedInAt) {
      reg.checkedInAt = new Date();
      await reg.save();
    }
    return res.json({ registration: reg });
  } catch (e) {
    return res.status(500).json({ error: 'Check-in failed.' });
  }
});

// DELETE /api/org/events/:id/registrations/:regId — cancel a registration
// and release its seats back to the ticket category and the event cap.
router.delete('/events/:id/registrations/:regId', authOrg, async (req, res) => {
  try {
    const event = await loadOwnEvent(req, res);
    if (!event) return;
    const reg = await Registration.findOne({ _id: req.params.regId, event: event._id });
    if (!reg) return res.status(404).json({ error: 'Registration not found.' });
    if (reg.status !== 'cancelled') {
      reg.status = 'cancelled';
      await reg.save();
      await releaseSeats(reg.ticketCategoryId, reg.quantity, { fromSold: true });
      await Event.updateOne({ _id: event._id }, { $inc: { soldCount: -reg.quantity } });
    }
    return res.json({ ok: true });
  } catch (e) {
    return res.status(500).json({ error: 'Could not cancel the registration.' });
  }
});

// CSV helpers — quote fields containing commas/quotes/newlines.
function csvCell(v) {
  const s = v === undefined || v === null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// GET /api/org/events/:id/registrations/export — CSV download.
router.get('/events/:id/registrations/export', authOrg, async (req, res) => {
  try {
    const event = await loadOwnEvent(req, res);
    if (!event) return;
    const regs = await Registration.find({ event: event._id }).sort({ createdAt: 1 }).lean();
    // Form fields whose label duplicates a core column (e.g. the default
    // form's "Full Name" / "Email" / "Phone") would repeat that column in
    // the export — skip them so each value appears exactly once.
    const CORE_BY_LABEL = { 'full name': true, email: true, phone: true };
    const fieldLabels = [];
    for (const r of regs) {
      for (const f of r.fields) {
        if (CORE_BY_LABEL[String(f.label || '').trim().toLowerCase()]) continue;
        if (!fieldLabels.includes(f.label)) fieldLabels.push(f.label);
      }
    }
    const header = ['Registration ID', 'Name', 'Email', 'Phone', 'Ticket Category', 'Quantity', 'Status', 'Registered At', ...fieldLabels];
    const lines = [header.map(csvCell).join(',')];
    for (const r of regs) {
      const byLabel = Object.fromEntries(r.fields.map((f) => [f.label, f.value]));
      const row = [
        r.registrationId,
        r.name,
        r.email,
        r.phone,
        r.ticketCategory,
        r.quantity,
        r.status,
        new Date(r.createdAt).toISOString(),
        ...fieldLabels.map((l) => {
          const val = byLabel[l];
          if (val && typeof val === 'object') return val.url || val.name || '';
          return Array.isArray(val) ? val.join('; ') : val ?? '';
        }),
      ];
      lines.push(row.map(csvCell).join(','));
    }
    const filename = `${event.slug}-participants.csv`;
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(lines.join('\n'));
  } catch (e) {
    return res.status(500).json({ error: 'Could not export participants.' });
  }
});

module.exports = router;
