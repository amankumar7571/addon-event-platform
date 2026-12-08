// Small helpers shared by routes.

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

const EMAIL_RE = /^\S+@\S+\.\S+$/;
const PHONE_RE = /^[+]?[0-9][0-9\s\-()]{6,18}$/;

function isEmail(v) {
  return typeof v === 'string' && EMAIL_RE.test(v.trim());
}
function isPhone(v) {
  return typeof v === 'string' && PHONE_RE.test(v.trim());
}

// Unique, human-readable registration id, e.g. EVT-7K2Q9P.
function makeRegistrationId() {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no confusing 0/O/1/I
  let s = '';
  for (let i = 0; i < 6; i += 1) s += chars[Math.floor(Math.random() * chars.length)];
  return `EVT-${s}`;
}

module.exports = { slugify, isEmail, isPhone, makeRegistrationId };
