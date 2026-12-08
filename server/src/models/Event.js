const mongoose = require('mongoose');

// One block on the public landing page, e.g. About / Schedule / Speakers /
// Sponsors / Venue / FAQs / Contact. `items` holds the repeating rows inside
// a section (a speaker, a schedule slot, an FAQ pair, a sponsor, ...).
const sectionSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      required: true,
      enum: ['about', 'schedule', 'speakers', 'sponsors', 'venue', 'faqs', 'contact', 'custom'],
    },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    body: { type: String, default: '', maxlength: 5000 },
    visible: { type: Boolean, default: true },
    order: { type: Number, default: 0 },
    items: [
      {
        title: { type: String, default: '', maxlength: 200 },
        subtitle: { type: String, default: '', maxlength: 200 },
        text: { type: String, default: '', maxlength: 2000 },
        image: { type: String, default: '' },
      },
    ],
  },
  { _id: true }
);

// One field of the dynamic registration form.
const formFieldSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true }, // stable id, e.g. "college"
    label: { type: String, required: true, trim: true, maxlength: 120 },
    type: {
      type: String,
      required: true,
      enum: ['short_text', 'long_text', 'email', 'phone', 'number', 'dropdown', 'radio', 'checkbox', 'date', 'file'],
    },
    required: { type: Boolean, default: false },
    placeholder: { type: String, default: '', maxlength: 200 },
    options: [{ type: String, maxlength: 120 }], // for dropdown / radio / checkbox
    // Custom validation rules (bonus): min/max length, number range, regex.
    validation: {
      minLength: { type: Number, min: 0 },
      maxLength: { type: Number, min: 0 },
      min: { type: Number },
      max: { type: Number },
      pattern: { type: String, maxlength: 200 },
      // File fields only: comma-separated extensions and max size in MB.
      allowedFileTypes: { type: String, default: '', maxlength: 200 },
      maxFileSizeMB: { type: Number, min: 0, max: 50 },
    },
    order: { type: Number, default: 0 },
  },
  { _id: true }
);

const eventSchema = new mongoose.Schema(
  {
    org: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 150 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, default: '', maxlength: 5000 },
    category: { type: String, default: 'General', trim: true, maxlength: 80 },
    date: { type: Date, required: true },
    startTime: { type: String, default: '', maxlength: 10 }, // "10:00"
    endTime: { type: String, default: '', maxlength: 10 },
    venue: { type: String, default: '', maxlength: 300 },
    mode: { type: String, enum: ['online', 'offline', 'hybrid'], default: 'offline' },
    organizerName: { type: String, default: '', maxlength: 120 },
    organizerEmail: { type: String, default: '', trim: true, maxlength: 120 },
    organizerPhone: { type: String, default: '', maxlength: 20 },
    contactInfo: { type: String, default: '', maxlength: 1000 },
    banner: { type: String, default: '' }, // uploaded image URL/path
    logo: { type: String, default: '' },
    videoUrl: { type: String, default: '', maxlength: 500 },
    // draft = being built, published = public link live, closed = registrations
    // stopped but page visible, unpublished = hidden, cancelled = called off.
    status: {
      type: String,
      enum: ['draft', 'published', 'unpublished', 'closed', 'cancelled'],
      default: 'draft',
    },
    registrationStart: { type: Date },
    registrationEnd: { type: Date },
    maxRegistrations: { type: Number, min: 1, max: 1000000 }, // overall cap, optional
    // Confirmed registrations across all categories. Guarded atomically like
    // the per-category counters, so the event-level cap cannot be oversold
    // by concurrent requests either.
    soldCount: { type: Number, default: 0, min: 0 },
    theme: {
      template: { type: String, enum: ['classic', 'modern', 'minimal'], default: 'classic' },
      primaryColor: { type: String, default: '#e11d48' },
      secondaryColor: { type: String, default: '#1e293b' },
      backgroundColor: { type: String, default: '#ffffff' },
      fontFamily: { type: String, default: 'Inter, system-ui, sans-serif' },
    },
    sections: [sectionSchema],
    formFields: [formFieldSchema],
    // Tickets live in the TicketCategory collection (see that model): the
    // seat counters must be updatable atomically, which an embedded array
    // cannot do safely under concurrency.
  },
  { timestamps: true }
);

eventSchema.index({ org: 1, createdAt: -1 });
// (slug already has a unique index via `unique: true` on the field.)
// Public directory + dashboard filters: published/upcoming listings.
eventSchema.index({ status: 1, date: 1 });

module.exports = mongoose.model('Event', eventSchema);
