// Ticket-category helpers shared by the org and public routers.
//
// The concurrency rule (see research §4): NEVER read a seat count, check it
// in JS, then write. The only safe pattern is to put the condition in the
// write itself — one atomic findOneAndUpdate with an $expr guard — so two
// concurrent requests for the last seat cannot both succeed.

const mongoose = require('mongoose');
const TicketCategory = require('../models/TicketCategory');

// All categories of an event with their derived `remaining` seats.
async function listTicketCategories(eventId, session = null) {
  const q = TicketCategory.find({ event: eventId }).sort({ sortOrder: 1, createdAt: 1 });
  if (session) q.session(session);
  const cats = await q.lean();
  return cats.map((c) => ({
    ...c,
    remaining: Math.max(0, c.quantity - c.soldCount - c.reservedCount),
  }));
}

// Availability summary used by the org dashboard and the public page.
async function ticketAvailability(eventId, session = null) {
  const tickets = await listTicketCategories(eventId, session);
  const totalRegistered = tickets.reduce((n, t) => n + t.soldCount, 0);
  return { tickets, totalRegistered };
}

// Atomically reserve `qty` seats on one category. Returns the updated
// category, or null when there are not enough seats left (caller answers
// 409 Sold out). The $expr guard runs inside the write, so the check and
// the decrement cannot interleave with another request.
async function reserveSeats(ticketCategoryId, eventId, qty, session) {
  return TicketCategory.findOneAndUpdate(
    {
      _id: ticketCategoryId,
      event: eventId,
      $expr: {
        $gte: [{ $subtract: ['$quantity', { $add: ['$soldCount', '$reservedCount'] }] }, qty],
      },
    },
    { $inc: { reservedCount: qty } },
    { new: true, session }
  );
}

// Confirm a reservation: move seats from reserved to sold.
async function confirmSeats(ticketCategoryId, qty, session) {
  return TicketCategory.findOneAndUpdate(
    { _id: ticketCategoryId },
    { $inc: { reservedCount: -qty, soldCount: qty } },
    { new: true, session }
  );
}

// Release seats (registration failed after reserving, or a registration
// was cancelled).
async function releaseSeats(ticketCategoryId, qty, { fromSold = false } = {}, session) {
  const inc = fromSold
    ? { soldCount: -qty }
    : { reservedCount: -qty };
  return TicketCategory.findOneAndUpdate(
    { _id: ticketCategoryId },
    { $inc: inc },
    { new: true, session }
  );
}

// Sync an event's categories from the array the organizer submits in the
// builder (PUT /api/org/events/:id { tickets: [...] }).
//  - Matched by _id when given, else by name.
//  - A category removed from the list is deleted ONLY if it has no sales;
//    with sales it is hidden instead (same rule as Eventbrite/Luma: ticket
//    types cannot be deleted after they have orders).
//  - quantity may never drop below seats already sold + reserved.
async function syncTicketCategories(event, orgId, submitted, session = null) {
  const existing = await TicketCategory.find({ event: event._id }).session(session);
  const byId = new Map(existing.map((c) => [String(c._id), c]));
  const byName = new Map(existing.map((c) => [c.name.toLowerCase(), c]));
  const kept = new Set();

  for (const [i, t] of (submitted || []).map((x, idx) => [idx, x])) {
    if (!t || !t.name || !Number.isFinite(Number(t.quantity)) || Number(t.quantity) < 1) {
      const err = new Error('Each ticket category needs a name and a quantity of at least 1.');
      err.status = 400;
      throw err;
    }
    const qty = Math.floor(Number(t.quantity));
    let cat = (t._id && byId.get(String(t._id))) || byName.get(String(t.name).toLowerCase().trim());
    const patch = {
      name: String(t.name).trim(),
      description: String(t.description || '').slice(0, 500),
      price: Math.max(0, Number(t.price || 0)),
      quantity: qty,
      saleStartsAt: t.saleStartsAt ? new Date(t.saleStartsAt) : undefined,
      saleEndsAt: t.saleEndsAt ? new Date(t.saleEndsAt) : undefined,
      maxPerOrder: Math.min(20, Math.max(1, Number(t.maxPerOrder || 5))),
      isHidden: Boolean(t.isHidden),
      sortOrder: i,
    };
    if (cat) {
      if (qty < cat.soldCount + cat.reservedCount) {
        const err = new Error(
          `Cannot reduce "${cat.name}" below ${cat.soldCount + cat.reservedCount} seats already taken.`
        );
        err.status = 400;
        throw err;
      }
      Object.assign(cat, patch);
      await cat.save({ session });
    } else {
      cat = await new TicketCategory({ event: event._id, org: orgId, ...patch }).save({ session });
    }
    kept.add(String(cat._id));
  }

  // Remove categories the organizer dropped — or hide them if they have sales.
  for (const cat of existing) {
    if (kept.has(String(cat._id))) continue;
    if (cat.soldCount > 0 || cat.reservedCount > 0) {
      cat.isHidden = true;
      await cat.save({ session });
    } else {
      await cat.deleteOne({ session });
    }
  }
  return listTicketCategories(event._id, session);
}

module.exports = {
  listTicketCategories,
  ticketAvailability,
  reserveSeats,
  confirmSeats,
  releaseSeats,
  syncTicketCategories,
};
