const mongoose = require('mongoose');

// One ticket category for an event, e.g. General / Student Pass / VIP.
// Stored in its own collection (NOT embedded in Event) so seat counts can be
// updated atomically: the concurrency-safe source of truth is
//   remaining = quantity - soldCount - reservedCount
// and a registration reserves seats with a single findOneAndUpdate whose
// $expr guard only matches when enough seats remain. Two concurrent requests
// for the last seat can never both succeed — the second gets null and the
// API answers 409 Sold out. Never compute remaining by counting
// Registration documents at request time.
const ticketCategorySchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // Denormalized for tenant scoping: every ticket query can be filtered by
    // organizationId without a $lookup on the parent event.
    org: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, default: '', maxlength: 500 },
    // All registrations are free (brief); price kept in minor units for a
    // future paid tier. 0 = free.
    price: { type: Number, default: 0, min: 0 },
    quantity: { type: Number, required: true, min: 1, max: 100000 },
    soldCount: { type: Number, default: 0, min: 0 }, // confirmed registrations
    reservedCount: { type: Number, default: 0, min: 0 }, // unexpired holds
    saleStartsAt: { type: Date },
    saleEndsAt: { type: Date },
    maxPerOrder: { type: Number, default: 5, min: 1, max: 20 },
    isHidden: { type: Boolean, default: false },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true }
);

ticketCategorySchema.index({ event: 1, sortOrder: 1 });
ticketCategorySchema.index({ org: 1, event: 1 });

// Virtual: seats left. Never stored — derived from the counters.
ticketCategorySchema.virtual('remaining').get(function remaining() {
  return Math.max(0, this.quantity - this.soldCount - this.reservedCount);
});
ticketCategorySchema.set('toJSON', { virtuals: true });
ticketCategorySchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('TicketCategory', ticketCategorySchema);
