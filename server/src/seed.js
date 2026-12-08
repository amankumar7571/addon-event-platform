// Seed: creates the demo org + a published demo event so the public page
// works out of the box. Safe to re-run — it wipes the demo org first.
//
// Two ways to use it:
//  - `npm run seed` with MONGODB_URI set: seeds that database.
//  - Local dev (no MONGODB_URI): the server auto-seeds on startup, because
//    the in-memory database is empty on every boot.
// Usage: cd server && npm run seed
require('dotenv').config();
const bcrypt = require('bcryptjs');
const { connectDB, disconnectDB } = require('./db');
const Organization = require('./models/Organization');
const Admin = require('./models/Admin');
const Event = require('./models/Event');
const TicketCategory = require('./models/TicketCategory');
const Registration = require('./models/Registration');
const { defaultSections, defaultFormFields } = require('./utils/defaults');

const DEMO_EMAIL = 'test@evently.demo';
const DEMO_PASSWORD = 'Test@1234';
const ADMIN_EMAIL = 'admin@evently.demo';
const ADMIN_PASSWORD = 'Admin@1234';

async function seedDemo() {
  let org = await Organization.findOne({ email: DEMO_EMAIL });
  if (org) {
    await Registration.deleteMany({ org: org._id });
    await TicketCategory.deleteMany({ org: org._id });
    await Event.deleteMany({ org: org._id });
    await org.deleteOne();
  }
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  org = await Organization.create({
    name: 'Demo Events Org',
    slug: 'demo-events-org',
    email: DEMO_EMAIL,
    phone: '+91 98765 43210',
    passwordHash,
    description: 'Demo organization for the Evently platform — created by the seed script.',
  });

  // Platform admin (bonus module 10). One admin account for the demo.
  let admin = await Admin.findOne({ email: ADMIN_EMAIL });
  if (!admin) {
    admin = await Admin.create({
      name: 'Platform Admin',
      email: ADMIN_EMAIL,
      passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 10),
    });
  }

  const eventDate = new Date();
  eventDate.setDate(eventDate.getDate() + 30); // a month from now
  const regEnd = new Date();
  regEnd.setDate(regEnd.getDate() + 25);

  const event = await Event.create({
    org: org._id,
    name: 'TechFest 2027',
    slug: 'techfest-2027',
    description:
      'A full day of talks, workshops and demos on software, AI and careers — organised by Demo Events Org for students and early-career developers.',
    category: 'Technology',
    date: eventDate,
    startTime: '09:00',
    endTime: '17:00',
    venue: 'KIET Auditorium, Ghaziabad',
    mode: 'offline',
    organizerName: 'Demo Events Org',
    organizerEmail: DEMO_EMAIL,
    organizerPhone: '+91 98765 43210',
    contactInfo: 'Email test@evently.demo for any questions.',
    status: 'published',
    registrationEnd: regEnd,
    maxRegistrations: 200,
    theme: { template: 'modern', primaryColor: '#e11d48', secondaryColor: '#1e293b', backgroundColor: '#ffffff', fontFamily: 'Inter, system-ui, sans-serif' },
    sections: defaultSections('TechFest 2027'),
    formFields: defaultFormFields(),
  });

  await TicketCategory.insertMany([
    { event: event._id, org: org._id, name: 'General', description: 'General admission', quantity: 150, sortOrder: 0 },
    { event: event._id, org: org._id, name: 'Student Pass', description: 'For students with a valid college ID', quantity: 40, sortOrder: 1 },
    { event: event._id, org: org._id, name: 'VIP', description: 'Front-row seats + speaker lunch', quantity: 10, sortOrder: 2 },
  ]);

  console.log('[seed] Demo org:', DEMO_EMAIL, '/', DEMO_PASSWORD);
  console.log('[seed] Admin:', ADMIN_EMAIL, '/', ADMIN_PASSWORD);
  console.log('[seed] Demo event: /event/techfest-2027 (published)');
  return { org, event };
}

if (require.main === module) {
  (async () => {
    if (!process.env.MONGODB_URI) {
      console.log('[seed] No MONGODB_URI set — the server auto-seeds demo data on startup in in-memory mode.');
      console.log('[seed] Just run: npm run dev');
      process.exit(0);
    }
    await connectDB();
    await seedDemo();
    await disconnectDB();
  })().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}

module.exports = { seedDemo, DEMO_EMAIL, DEMO_PASSWORD, ADMIN_EMAIL, ADMIN_PASSWORD };
