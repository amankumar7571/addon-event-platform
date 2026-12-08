const mongoose = require('mongoose');

// An organization is the account that creates and owns events.
// Passwords are never stored in plain text — only a bcrypt hash.
const organizationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    // Public handle for the org (e.g. "demo-events-org"). Unique so a
    // future public org page can live at /org/:slug. Sparse so orgs created
    // before this field existed keep working; every new signup gets one.
    slug: { type: String, unique: true, sparse: true, lowercase: true, trim: true, maxlength: 80 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Invalid email address'],
    },
    phone: { type: String, required: true, trim: true, maxlength: 20 },
    passwordHash: { type: String, required: true, select: false },
    logo: { type: String, default: '' }, // URL/path of the uploaded logo
    description: { type: String, default: '', maxlength: 2000 },
    // Platform admin can deactivate an org: it can no longer log in and its
    // published events disappear from the public directory.
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

// Hide the hash whenever an org is serialized to JSON.
organizationSchema.methods.toPublicJSON = function toPublicJSON() {
  const obj = this.toObject();
  delete obj.passwordHash;
  return obj;
};

module.exports = mongoose.model('Organization', organizationSchema);
