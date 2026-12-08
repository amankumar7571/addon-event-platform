const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Organization = require('../models/Organization');
const { authOrg } = require('../middleware/auth');
const { uploadImage } = require('../middleware/upload');
const { isEmail, isPhone, slugify } = require('../utils/helpers');

const router = express.Router();

function signToken(org) {
  return jwt.sign(
    { orgId: org._id.toString(), email: org.email, role: 'org' },
    process.env.JWT_SECRET || 'dev-secret-change-me',
    { expiresIn: process.env.JWT_EXPIRES_IN || '24h' }
  );
}

// POST /api/auth/register — org sign-up. Accepts multipart (logo file) or JSON.
router.post('/register', uploadImage.single('logo'), async (req, res) => {
  try {
    const { name, email, phone, password, description } = req.body;
    if (!name || !email || !phone || !password) {
      return res.status(400).json({ error: 'Organization name, email, phone and password are required.' });
    }
    if (!isEmail(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });
    if (!isPhone(phone)) return res.status(400).json({ error: 'Please enter a valid phone number.' });
    if (String(password).length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }
    const existing = await Organization.findOne({ email: email.toLowerCase().trim() });
    if (existing) return res.status(409).json({ error: 'An organization with this email already exists.' });

    // Unique public slug for the org (demo-events-org, demo-events-org-2, …).
    const base = slugify(name) || 'org';
    let slug = base;
    let n = 2;
    while (await Organization.findOne({ slug })) {
      slug = `${base}-${n}`;
      n += 1;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const org = await Organization.create({
      name: name.trim(),
      slug,
      email: email.toLowerCase().trim(),
      phone: phone.trim(),
      passwordHash,
      description: (description || '').trim(),
      logo: req.file ? `/uploads/${req.file.filename}` : '',
    });
    return res.status(201).json({ token: signToken(org), org: org.toPublicJSON() });
  } catch (e) {
    return res.status(500).json({ error: 'Could not create the organization. Please try again.' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email and password are required.' });
    const org = await Organization.findOne({ email: String(email).toLowerCase().trim() }).select('+passwordHash');
    if (!org) return res.status(401).json({ error: 'No account found for this email.' });
    if (org.isActive === false) {
      return res.status(403).json({ error: 'This organization has been deactivated. Contact the platform admin.' });
    }
    const ok = await bcrypt.compare(password, org.passwordHash);
    if (!ok) return res.status(401).json({ error: 'Incorrect password.' });
    return res.json({ token: signToken(org), org: org.toPublicJSON() });
  } catch (e) {
    return res.status(500).json({ error: 'Login failed. Please try again.' });
  }
});

// GET /api/auth/me — current signed-in org.
router.get('/me', authOrg, async (req, res) => {
  const org = await Organization.findById(req.orgId);
  if (!org) return res.status(404).json({ error: 'Organization not found.' });
  return res.json({ org: org.toPublicJSON() });
});

// PUT /api/auth/profile — update name/phone/description/logo.
router.put('/profile', authOrg, uploadImage.single('logo'), async (req, res) => {
  try {
    const { name, phone, description } = req.body;
    const patch = {};
    if (name) patch.name = String(name).trim();
    if (phone) {
      if (!isPhone(phone)) return res.status(400).json({ error: 'Please enter a valid phone number.' });
      patch.phone = String(phone).trim();
    }
    if (description !== undefined) patch.description = String(description).slice(0, 2000);
    if (req.file) patch.logo = `/uploads/${req.file.filename}`;
    const org = await Organization.findByIdAndUpdate(req.orgId, patch, { new: true });
    if (!org) return res.status(404).json({ error: 'Organization not found.' });
    return res.json({ org: org.toPublicJSON() });
  } catch (e) {
    return res.status(500).json({ error: 'Could not update the profile.' });
  }
});

module.exports = router;
