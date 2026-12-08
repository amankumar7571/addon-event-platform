const mongoose = require('mongoose');

// One participant registration. `fields` stores every submitted form value
// (label + value) so custom/dynamic fields survive even if the form changes
// later. name/email/phone are also copied to top-level fields for searching.
// ticketCategoryId references the TicketCategory (the seat counters live
// there); ticketCategory keeps the denormalized name for lists/CSV.
const registrationSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    org: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    registrationId: { type: String, required: true, unique: true, index: true }, // e.g. EVT-7K2Q9P
    ticketCategoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'TicketCategory', required: true, index: true },
    ticketCategory: { type: String, required: true, trim: true, maxlength: 80 },
    quantity: { type: Number, default: 1, min: 1, max: 20 },
    name: { type: String, required: true, trim: true, maxlength: 150 },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, default: '', trim: true, maxlength: 20 },
    status: {
      type: String,
      enum: ['confirmed', 'waitlisted', 'cancelled'],
      default: 'confirmed',
      index: true,
    },
    fields: [
      {
        key: { type: String, required: true },
        label: { type: String, required: true },
        value: { type: mongoose.Schema.Types.Mixed, default: '' },
      },
    ],
    // QR ticket (bonus): data URL of a QR code encoding the check-in URL.
    // Generated at registration time so the confirmation page can show it
    // without another request.
    qrCode: { type: String, default: '' },
    checkedInAt: { type: Date, default: null },
  },
  { timestamps: true }
);

registrationSchema.index({ event: 1, createdAt: -1 });
registrationSchema.index({ event: 1, email: 1 });
registrationSchema.index({ ticketCategoryId: 1, status: 1 });
registrationSchema.index({ event: 1, name: 'text', email: 'text', phone: 'text' });

module.exports = mongoose.model('Registration', registrationSchema);
