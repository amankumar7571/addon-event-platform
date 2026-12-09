const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Admin = require('../models/Admin');
const Organization = require('../models/Organization');
const Event = require('../models/Event');
const Registration = require('../models/Registration');
const TicketCategory = require('../models/TicketCategory');
const { authAdmin } = require('../middleware/auth');

const router = express.Router();

function signAdminToken(admin) {
  return jwt.sign(
    { adminId: admin._id.toString(), email: admin.email, role: 'platform_admin' },
    process.env.JWT_SECRET || 'dev-secret-change-me',
    { expiresIn: process.env.JWT_EXPIRES_IN || '24h' }
  );
}

// POST /api/admin/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email and password are required.' });
    const admin = await Admin.findOne({ email: String(email).toLowerCase().trim() }).select('+passwordHash');
    // One generic message for unknown email and wrong password alike.
    if (!admin) return res.status(401).json({ error: 'Invalid credentials.' });
    const ok = await bcrypt.compare(password, admin.passwordHash);
    if (!ok) return res.status(401).json({ error: 'Invalid credentials.' });
    return res.json({ token: signAdminToken(admin), admin: admin.toPublicJSON() });
  } catch (e) {
    return res.status(500).json({ error: 'Login failed. Please try again.' });
  }
});

// GET /api/admin/me
router.get('/me', authAdmin, async (req, res) => {
  const admin = await Admin.findById(req.adminId);
  if (!admin) return res.status(404).json({ error: 'Admin not found.' });
  return res.json({ admin: admin.toPublicJSON() });
});

// GET /api/admin/stats — platform totals.
router.get('/stats', authAdmin, async (req, res) => {
  try {
    const [totalOrgs, activeOrgs, totalEvents, publishedEvents, totalRegistrations] = await Promise.all([
      Organization.countDocuments({}),
      Organization.countDocuments({ isActive: true }),
      Event.countDocuments({}),
      Event.countDocuments({ status: 'published' }),
      Registration.countDocuments({ status: 'confirmed' }),
    ]);
    return res.json({ stats: { totalOrgs, activeOrgs, totalEvents, publishedEvents, totalRegistrations } });
  } catch (e) {
    return res.status(500).json({ error: 'Could not load admin stats.' });
  }
});

// GET /api/admin/orgs — every organization with its event/registration counts.
router.get('/orgs', authAdmin, async (req, res) => {
  try {
    const orgs = await Organization.find({}).sort({ createdAt: -1 }).lean();
    const [eventCounts, regCounts] = await Promise.all([
      Event.aggregate([{ $group: { _id: '$org', count: { $sum: 1 } } }]),
      Registration.aggregate([
        { $match: { status: 'confirmed' } },
        { $group: { _id: '$org', count: { $sum: '$quantity' } } },
      ]),
    ]);
    const byOrg = (rows) => Object.fromEntries(rows.map((r) => [String(r._id), r.count]));
    const eventsByOrg = byOrg(eventCounts);
    const regsByOrg = byOrg(regCounts);
    return res.json({
      orgs: orgs.map((o) => ({
        ...o,
        passwordHash: undefined,
        eventsCount: eventsByOrg[String(o._id)] || 0,
        registrationsCount: regsByOrg[String(o._id)] || 0,
      })),
    });
  } catch (e) {
    return res.status(500).json({ error: 'Could not list organizations.' });
  }
});

// POST /api/admin/orgs/:id/activate | /deactivate
router.post('/orgs/:id/:action(activate|deactivate)', authAdmin, async (req, res) => {
  try {
    const org = await Organization.findById(req.params.id);
    if (!org) return res.status(404).json({ error: 'Organization not found.' });
    org.isActive = req.params.action === 'activate';
    await org.save();
    return res.json({ org: org.toPublicJSON() });
  } catch (e) {
    return res.status(500).json({ error: 'Could not update the organization.' });
  }
});

// GET /api/admin/events — every event on the platform with its org.
router.get('/events', authAdmin, async (req, res) => {
  try {
    const events = await Event.find({})
      .sort({ createdAt: -1 })
      .populate('org', 'name email isActive')
      .lean();
    const counts = await Registration.aggregate([
      { $match: { status: 'confirmed' } },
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

// POST /api/admin/events/:id/takedown — hide an inappropriate event from the
// public directory (status becomes unpublished; the org keeps the record).
router.post('/events/:id/takedown', authAdmin, async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ error: 'Event not found.' });
    event.status = 'unpublished';
    await event.save();
    return res.json({ event });
  } catch (e) {
    return res.status(500).json({ error: 'Could not take down the event.' });
  }
});

// POST /api/admin/events/:id/restore — publish a taken-down event again.
router.post('/events/:id/restore', authAdmin, async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ error: 'Event not found.' });
    const cats = await TicketCategory.find({ event: event._id, isHidden: false });
    if (!cats.length) {
      return res.status(400).json({ error: 'The event has no ticket categories to publish with.' });
    }
    event.status = 'published';
    await event.save();
    return res.json({ event });
  } catch (e) {
    return res.status(500).json({ error: 'Could not restore the event.' });
  }
});

module.exports = router;
