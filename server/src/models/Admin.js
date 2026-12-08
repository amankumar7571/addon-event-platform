const mongoose = require('mongoose');

// Platform admin — a separate account from organizations. Admins manage the
// whole platform (all orgs, all events) and never belong to an organization.
// Seeded by seed.js: admin@evently.demo / Admin@1234 (change in production).
const adminSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Invalid email address'],
    },
    passwordHash: { type: String, required: true, select: false },
  },
  { timestamps: true }
);

adminSchema.methods.toPublicJSON = function toPublicJSON() {
  const obj = this.toObject();
  delete obj.passwordHash;
  return obj;
};

module.exports = mongoose.model('Admin', adminSchema);
