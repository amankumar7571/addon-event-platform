// Image uploads: Cloudinary when configured, local disk in dev only.
//
// Production (Render free) has NO persistent disk — files written there
// vanish on every deploy/restart. So in production, uploads REQUIRE
// Cloudinary (CLOUDINARY_CLOUD_NAME + CLOUDINARY_API_KEY +
// CLOUDINARY_API_SECRET) and the route answers 400 without it, telling the
// organizer to paste an image URL instead. In local dev without Cloudinary
// keys we fall back to server/uploads so the flow still works end to end.
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const cloudConfigured = Boolean(
  process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET
);

let storage;
if (cloudConfigured) {
  // eslint-disable-next-line global-require
  const cloudinary = require('cloudinary').v2;
  // eslint-disable-next-line global-require
  const { CloudinaryStorage } = require('multer-storage-cloudinary');
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
  storage = new CloudinaryStorage({
    cloudinary,
    params: { folder: 'evently', allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg'] },
  });
} else if (process.env.NODE_ENV === 'production') {
  // No local disk in production: fail uploads with a clear message instead
  // of silently writing files that vanish on the next restart.
  storage = {
    _handleFile(_req, _file, cb) {
      cb(new Error('Image uploads need Cloudinary configured (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET). Paste an image URL instead.'));
    },
    _removeFile(_req, _file, cb) { cb(null); },
  };
} else {
  const uploadDir = path.join(__dirname, '..', '..', 'uploads');
  if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
  storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadDir),
    filename: (_req, file, cb) => {
      const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
      cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}-${safe}`);
    },
  });
  console.log('[upload] Cloudinary not configured — using local disk (dev only).');
}

function imageFilter(_req, file, cb) {
  const ok = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml'].includes(file.mimetype);
  cb(ok ? null : new Error('Only image files (jpg, png, webp, gif, svg) are allowed.'), ok);
}

const uploadImage = multer({
  storage,
  fileFilter: imageFilter,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
});

module.exports = { uploadImage, cloudConfigured };
