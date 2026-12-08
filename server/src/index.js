require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
const { connectDB } = require('./db');
const authRoutes = require('./routes/auth');
const orgRoutes = require('./routes/org');
const publicRoutes = require('./routes/public');
const adminRoutes = require('./routes/admin');

const app = express();
const PORT = process.env.PORT || 5000;

// Security headers.
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

// CORS: only the configured frontend origins may call the API from a
// browser (with credentials). CLIENT_URL is a comma-separated list — the
// first entry is the canonical site, the rest are extra origins (e.g. the
// Vercel address alongside the custom domain). A function check reflects
// the header only for a listed origin — a fixed string would echo the
// header even for a foreign Origin, which browsers reject anyway but is
// sloppy.
const CLIENT_URLS = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',').map((s) => s.trim()).filter(Boolean);
app.use(cors({
  origin: (origin, cb) => {
    if (!origin || CLIENT_URLS.includes(origin)) return cb(null, true);
    return cb(null, false);
  },
  credentials: true,
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

// Uploaded banners/logos (dev fallback only — see middleware/upload.js).
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

// Brute-force protection on sign-in endpoints: 20 attempts per 15 minutes
// per IP. Legitimate users never hit this; password guessing does.
// AUTH_RATE_LIMIT_MAX overrides the limit (e2e harness raises it so a full
// browser run is not blocked by its own logins).
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.AUTH_RATE_LIMIT_MAX || 20),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many sign-in attempts. Please try again in 15 minutes.' },
});
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/admin/login', authLimiter);

// Public registrations get a looser limit so a real rush of visitors is not
// blocked, while automated spam still is.
const publicLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many requests. Please try again shortly.' },
});
app.use('/api/public', publicLimiter);

app.use('/api/auth', authRoutes);
app.use('/api/org', orgRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/admin', adminRoutes);

app.get('/api/health', (_req, res) => res.json({ ok: true, time: new Date().toISOString() }));

// In production the Express server also serves the built React app, so the
// whole platform deploys as one service.
const clientBuild = path.join(__dirname, '..', '..', 'client', 'dist');
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(clientBuild));
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) {
      return res.status(404).json({ error: 'Not found.' });
    }
    return res.sendFile(path.join(clientBuild, 'index.html'));
  });
}

// Error handler: upload problems come back as clean 400s; everything else
// is a generic 500 — never leak stack traces or internals to the client.
app.use((err, _req, res, _next) => {
  if (err && err.message && err.message.includes('Only image files')) {
    return res.status(400).json({ error: err.message });
  }
  if (err && err.message && err.message.includes('Image uploads need Cloudinary')) {
    return res.status(400).json({ error: err.message });
  }
  if (err && err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'Image is too large (max 5 MB).' });
  }
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON in request body.' });
  }
  // A malformed ObjectId (e.g. /api/org/events/not-an-id) is a bad request,
  // not a server error — answer 400 instead of 500.
  if (err && err.name === 'CastError') {
    return res.status(400).json({ error: 'Invalid id.' });
  }
  console.error(err);
  return res.status(500).json({ error: 'Something went wrong.' });
});

async function start() {
  await connectDB();
  // In-memory dev mode starts empty on every boot, so seed the demo org +
  // published demo event automatically. With a real MONGODB_URI nothing is
  // seeded — run `npm run seed` explicitly instead.
  if (!process.env.MONGODB_URI) {
    // eslint-disable-next-line global-require
    const { seedDemo } = require('./seed');
    await seedDemo();
  }
  app.listen(PORT, () => console.log(`[server] Listening on http://localhost:${PORT}`));
}

if (require.main === module) start();

module.exports = app;
