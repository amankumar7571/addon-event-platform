// Verify the indexes the Mongoose models define are actually created in
// the database. Run:  cd server && node scripts/check-indexes.js
// Exits 0 when every expected index exists, 1 otherwise.
//
// The dev database is the same in-memory replica set the server uses when
// MONGODB_URI is unset (see src/db.js), so this proves Mongoose creates
// the indexes on a fresh database. With MONGODB_URI set it checks that
// database instead.
//
// Index list, mapped from research §5 to the field names this codebase
// actually uses (org = organizationId, date = startsAt, registrationId =
// confirmationCode). Two research items intentionally have NO index here:
//  - holdExpiresAt: holds are counter-based (TicketCategory.reservedCount,
//    released by transaction abort) — there is no hold document and no
//    expiry timestamp to index. See server/src/utils/tickets.js.
//  - User organizationId+email: there is no separate User model — an
//    Organization IS the account, and Organization.email is unique.
const { connectDB, disconnectDB } = require('../src/db');
const Organization = require('../src/models/Organization');
const Admin = require('../src/models/Admin');
const Event = require('../src/models/Event');
const TicketCategory = require('../src/models/TicketCategory');
const Registration = require('../src/models/Registration');

// [model, collection, expected index key specs]
const EXPECTED = [
  [Organization, 'organizations', [{ email: 1 }, { slug: 1 }]],
  [Admin, 'admins', [{ email: 1 }]],
  [Event, 'events', [{ slug: 1 }, { org: 1, createdAt: -1 }, { status: 1, date: 1 }]],
  [TicketCategory, 'ticketcategories', [{ event: 1, sortOrder: 1 }, { org: 1, event: 1 }]],
  [
    Registration,
    'registrations',
    [
      { registrationId: 1 },
      { event: 1, createdAt: -1 },
      { event: 1, email: 1 },
      { ticketCategoryId: 1, status: 1 },
    ],
  ],
];

function sameKeys(a, b) {
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => a[k] === b[k]);
}

async function main() {
  await connectDB();
  let failures = 0;
  for (const [Model, collection, expected] of EXPECTED) {
    // Force Mongoose to create the schema indexes, then read back what
    // the database actually has. getIndexes() returns { name: [[field, dir],
    // ...] } — convert each entry to a plain key object for comparison.
    await Model.ensureIndexes();
    const actual = await Model.collection.getIndexes();
    const actualKeys = Object.values(actual).map((pairs) => Object.fromEntries(pairs));
    console.log(`\n${collection}:`);
    for (const want of expected) {
      const found = actualKeys.some((k) => sameKeys(k, want));
      console.log(`  ${found ? 'PASS' : 'FAIL'}  ${JSON.stringify(want)}`);
      if (!found) failures += 1;
    }
  }
  console.log(failures === 0 ? '\nAll expected indexes exist.' : `\n${failures} expected index(es) MISSING.`);
  await disconnectDB();
  process.exit(failures === 0 ? 0 : 1);
}

main().catch(async (e) => {
  console.error('check-indexes failed:', e.message);
  try { await disconnectDB(); } catch (_) { /* already down */ }
  process.exit(1);
});
