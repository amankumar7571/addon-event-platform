# Evently — Event Management & Registration Platform

Full-stack web app where organizations sign up, create events, build a public
landing page for each event (no code), collect registrations through a dynamic
form, and manage participants from a dashboard. All registrations are free —
no payment gateway.

Built from scratch for the **Addon Shareware hiring assignment** (Dec 2026).
Deadline: Fri 11 Dec 2026, 11:59 PM IST. Submission is a GitHub repo link +
live deployment URL via the assignment's Google Form — this repo is the code
side of that submission; it is not deployed or submitted yet.

## Tech stack (and why)

| Layer | Choice | Reason |
|---|---|---|
| Frontend | React + Vite, plain CSS, hash routing | Aman's stack; Vite gives fast dev + a single static build; plain CSS (no framework) keeps the bundle small and the styling fully explicit |
| Backend | Node.js + Express | Same language as the frontend, small and explicit; no framework magic to explain in the interview |
| Database | MongoDB + Mongoose | The data is document-shaped: an event embeds its landing-page sections and form definitions, which would be several join tables in SQL. Flexible subdocuments fit the dynamic form builder exactly |
| Auth | JWT + bcrypt | Stateless auth for a single-service deploy; passwords are bcrypt-hashed, never stored or logged; JWTs expire in 24h by default |
| File storage | Cloudinary when configured, local disk in dev | Brief requires Cloudinary-ready uploads; local disk (`server/uploads`, multer) keeps dev dependency-free. Without Cloudinary in production, uploads are rejected cleanly and organizers paste an image URL instead |
| Email | Resend → SMTP → Ethereal → console sandbox | One `sendMail` path, provider picked by env vars. Registration never fails because email failed — email is sent after the transaction commits, best-effort |

## Monorepo layout

```
addon-event-platform/
├── client/            # React + Vite SPA (hash routing, no extra deps)
│   ├── src/pages/     # Home, Login, Signup, Dashboard, EventWizard,
│   │                  # EventEdit, EventManage, PublicEvent, TicketPage,
│   │                  # AdminLogin, AdminPanel
│   ├── src/components/# PublicEventPage, SectionRenderer, DynamicForm,
│   │                  # FieldEditor, SectionEditor, TicketEditor, Chart, ui
│   └── src/lib/       # api.js (API client), session.js, utils.js
├── server/            # Express API
│   ├── src/models/    # Organization, Event, Registration, TicketCategory, Admin
│   ├── src/routes/    # auth, org (dashboard/events/registrations), public, admin
│   ├── src/middleware/# auth (JWT), upload (multer + Cloudinary)
│   ├── src/utils/     # slug/validation helpers, mailer, defaults, tickets
│   ├── src/seed.js    # demo org + published demo event + admin account
│   ├── test-e2e.sh    # curl end-to-end test of the whole API (38 checks)
│   ├── test-security.sh # curl security checks, BROWSER_TESTS.md S3–S15
│   └── test-concurrency.sh # 20 parallel requests, 1 seat — exactly 1 wins
├── e2e/               # Playwright (headless Chromium) browser tests, 57 scenarios
│   ├── run.mjs        # builds the client, starts API + preview, runs scenarios
│   ├── helpers.mjs    # API setup helpers (org/event/publish/register)
│   └── scenarios.mjs  # the full BROWSER_TESTS.md checklist as code
├── BROWSER_TESTS.md   # the full manual/browser test plan (A1–R3, S1–S15, E1–E6)
└── README.md
```

In production the Express server serves the built React app (`client/dist`),
so the whole platform deploys as **one service**.

## Run it locally

Prerequisites: Node.js 18+ and npm. No MongoDB install needed for local dev.

```bash
# 1. Backend
cd server
cp .env.example .env        # edit JWT_SECRET for real use
npm install
npm run dev                 # http://localhost:5000 (auto-seeds demo data)

# 2. Frontend (new terminal)
cd ../client
npm install
npm run dev                 # http://localhost:5173
```

With no `MONGODB_URI` set, the server starts an **in-memory MongoDB replica
set** (transactions need a replica set) and seeds the demo org + demo event
on boot. Data is temporary in that mode — set `MONGODB_URI` to a real
database (Atlas or local `mongod`) for data that persists. With `MONGODB_URI`
set, seed explicitly with `npm run seed`.

### Environment variables

Server — see `server/.env.example`:

| Variable | Required | Notes |
|---|---|---|
| `PORT` | no (5000) | API port |
| `MONGODB_URI` | no | Empty = in-memory MongoDB (dev/demo). Set to Atlas/local for persistence |
| `JWT_SECRET` | yes in prod | Long random string; default dev value must be changed |
| `JWT_EXPIRES_IN` | no (24h) | JWT lifetime for org + admin sign-in |
| `RESEND_API_KEY` | no | Set = confirmation emails via Resend (production) |
| `SMTP_HOST/PORT/USER/PASS/FROM` | no | Set = confirmation emails via that SMTP server |
| `CLOUDINARY_CLOUD_NAME/API_KEY/API_SECRET` | no in dev, yes in prod | Without these, uploads are rejected in production and stored on local disk in dev |
| `CLIENT_URL` | no | CORS origin for the frontend (default http://localhost:5173) — only this origin gets a CORS header |
| `AUTH_RATE_LIMIT_MAX` | no (20) | Auth attempts per 15 min per IP (raised by the e2e harness) |

Client — `client/.env.example`:

| Variable | Notes |
|---|---|
| `VITE_API_URL` | Default http://localhost:5000/api in dev, `/api` in production |

## Test credentials

Demo organization (seeded automatically in dev mode):

- Email: `test@evently.demo`
- Password: `Test@1234`

Demo admin (module 10 panel):

- Email: `admin@evently.demo`
- Password: `Admin@1234`

Demo published event: https://www.amankumar7571.xyz/#/event/techfest-2027
(TechFest 2027 — General 150 / Student Pass 40 / VIP 10 seats, max 200
registrations.) Live site: https://www.amankumar7571.xyz · API: https://evently-api-v6vu.onrender.com

## Database schema

```
Organization                    Event
  _id                             _id
  name                            org → Organization (indexed)
  slug (unique, sparse)           name, slug (unique), description
  email (unique)                  category, date, startTime, endTime
  passwordHash (bcrypt)           venue, mode (online/offline/hybrid)
  logo, description               organizerName/Email/Phone, contactInfo
  isActive (admin can deactivate) banner, logo, videoUrl
  createdAt, updatedAt            status: draft | published | unpublished |
                                          closed | cancelled
                                  registrationStart/End, maxRegistrations
Admin                             soldCount (atomic, event-level cap)
  _id                             theme { template, primaryColor,
  email (unique)                        secondaryColor, backgroundColor,
  passwordHash (bcrypt)                 fontFamily }
  createdAt                       sections[] (embedded)
                                    { type, title, body, visible, order,
                                      items[] { title, subtitle, text, image } }
TicketCategory (own collection)   formFields[] (embedded)
  _id                               { key, label, type, required,
  event → Event (indexed)               placeholder, options[],
  org → Organization (indexed)          validation { minLength, maxLength,
  name, description, price                 min, max, pattern,
  quantity, soldCount,                      allowedFileTypes, maxFileSizeMB },
    reservedCount (atomic)                order }
  saleStartsAt, saleEndsAt
  maxPerOrder, isHidden, sortOrder
Registration
  _id
  event → Event (indexed)
  org → Organization (indexed)
  registrationId (unique, EVT-XXXXXX)
  ticketCategoryId → TicketCategory
  ticketCategory (name snapshot), quantity
  name, email, phone
  fields[] (embedded) { key, label, value }
  qrCode (data URL), status, checkedInAt
  createdAt, updatedAt
```

Design notes:

- **Sections and form definitions are embedded subdocuments** on the event —
  they are always read and written together with the event, and an event is
  never shared between orgs.
- **Ticket categories are their own collection** because they carry the
  atomic seat counters (`soldCount`/`reservedCount`). The event keeps only
  the event-level `soldCount` for the overall cap.
- **Seats are reserved atomically**: `findOneAndUpdate` with an `$expr`
  guard (`quantity − soldCount − reservedCount >= qty`) inside a MongoDB
  transaction, so two simultaneous registrations for the last seat cannot
  both succeed — exactly one wins (verified by `test-concurrency.sh`:
  20 parallel requests, 1 seat → 1×201, 19×409). The event-level cap
  (`maxRegistrations`) is guarded the same way. Registration is a 409 when
  the event or the category just sold out.
- **Registrations store a snapshot** of every submitted field (`fields[]`
  with label + value) so a participant's answers survive later edits to the
  form. `name/email/phone` are also top-level fields for search.
- **Org isolation is enforced server-side**: every org query filters by the
  org id from the JWT (`loadOwnEvent`), so one org can never read, edit,
  delete or export another org's events or registrations, even by guessing
  ids. Cross-org access answers 404 (not 403, so ids are not confirmed to
  exist).
- **Public pages only expose published/closed events**; drafts, cancelled
  and unpublished events 404, as do events of deactivated orgs. The public
  list projects only public fields (no internal data, no password hashes).
- **The public "open" check deliberately does not pre-check seats** — a
  pre-check would race the atomic reservation, so sold out is always a 409
  from the reserve step (see the comment on `registrationOpen` in
  `server/src/routes/public.js`). What the visitor SEES is different: the
  public page renders sold-out / low-stock state from the availability data
  it already fetched — a sold-out event shows a banner and no registration
  form, and a category with 1–10 seats left shows "Only X left!". That is
  display only; the 409 stays the enforcement.
- **Confirmation emails are best-effort**: sent after the transaction
  commits; a mail failure is logged and never fails the registration.
  In dev with no mail provider configured, Ethereal is tried first and the
  email is logged to the console (sandbox mode) when Ethereal is unreachable.
- **Indexes are verified, not assumed**: compound indexes exist for the
  hot queries — Event `{org, createdAt}`, `{status, date}`; TicketCategory
  `{event, sortOrder}`, `{org, event}`; Registration `{event, createdAt}`,
  `{event, email}`, `{ticketCategoryId, status}`; plus unique indexes on
  Organization email/slug, Event slug and Registration registrationId.
  `server/scripts/check-indexes.js` boots the models, forces index
  creation and fails if any expected index is missing from the database
  (step 29 of `test-e2e.sh`). Holds are counter-based (`reservedCount`,
  released by transaction abort), so there is no hold document and no
  `holdExpiresAt` index; likewise there is no separate User model —
  Organization IS the account and its email is unique.

## API overview

Auth: `POST /api/auth/register` (multipart, optional logo),
`POST /api/auth/login`, `GET /api/auth/me`, `PUT /api/auth/profile`.

Org (JWT required): `GET /api/org/dashboard`, `GET/POST /api/org/events`,
`GET/PUT/DELETE /api/org/events/:id`,
`POST /api/org/events/:id/publish|unpublish|close|cancel`,
`POST /api/org/events/:id/banner|logo` (image upload),
`GET /api/org/events/:id/registrations` (`?q=&category=&date=&page=`),
`GET /api/org/events/:id/registrations/export` (CSV download),
`GET /api/org/events/:id/stats` (per-day + per-category),
`POST /api/org/events/:id/registrations/:regId/check-in`,
`DELETE /api/org/events/:id/registrations/:regId` (cancel, releases seats).

Public: `GET /api/public/events`, `GET /api/public/events/:slug`,
`POST /api/public/events/:slug/register`,
`POST /api/public/events/:slug/upload/:fieldKey` (file form field),
`GET /api/public/tickets/:registrationId` (QR ticket).

Admin (admin JWT required): `POST /api/admin/login`, `GET /api/admin/me`,
`GET /api/admin/stats`, `GET /api/admin/orgs`, `GET /api/admin/events`,
`POST /api/admin/orgs/:id/activate|deactivate`,
`POST /api/admin/events/:id/takedown|restore`.

Full request/response shapes are in the route files under `server/src/routes/`.

## Testing

Three API suites (each needs a fresh server — they create their own data
and the auth rate limit is per-IP):

```bash
cd server
npm run dev            # in a terminal; keep it running on :5000
bash test-e2e.sh       # 39 checks: signup/login, publish, registration,
                       # duplicate/sold-out/cancel, dashboard, search, CSV,
                       # cross-org isolation, admin, bad input, rate limit,
                       # DB index verification (scripts/check-indexes.js)
bash test-security.sh  # 35 checks: dashboard isolation, JWT required +
                       # tampered, no password leaks, no secrets in git,
                       # helmet + CORS allowlist, public data only, no stack
                       # traces, 5 MB upload limit, deactivate hides events
bash test-concurrency.sh # 20 parallel registrations, 1 seat → 1 wins
```

Browser tests (real headless Chromium against the production build):

```bash
cd e2e
npm install            # playwright-core (Chromium is already downloaded)
node run.mjs           # all 57 scenarios; exits non-zero on any failure
node run.mjs a3 p2     # a subset, by scenario id
```

The runner builds the client, starts the API on :5001 and the preview on
:4173, drives one fresh browser context per scenario, and fails a scenario
on any console error or failed request (expected 4xx API responses — wrong
password, duplicate email, sold out — are excluded). Screenshots land in
`e2e/fail-<id>.png` on failure.

**Latest results (8 Dec 2026, final code):**

- `server/test-e2e.sh` — ALL TESTS PASSED (39 checks, incl. DB index verification)
- `server/test-security.sh` — ALL SECURITY TESTS PASSED (35 checks)
- `server/test-concurrency.sh` — PASSED, no oversell (1×201, 19×409)
- `e2e/run.mjs` — **57/57 scenarios passed**, zero console errors,
  zero failed requests (see `BROWSER_TESTS.md` for the checklist)

## Features completed

- [x] Org registration/login/logout, bcrypt passwords, JWT auth (24h), server-side org isolation (404s)
- [x] Dashboard: totals, active events, registrations, upcoming/past events, recent registrations
- [x] Event creation wizard: 5 steps (basics → when & where → tickets → form → review + live preview), draft autosave, reload restores progress
- [x] Landing page builder: 8 section types, add/remove/reorder (drag-and-drop + up/down buttons)/show-hide, edit title/body/items, **3 templates** (Modern/Classic/Minimal), theme colours + font, banner/logo file upload + paste-URL, desktop/mobile preview of the unsaved draft
- [x] Dynamic registration form builder: **all 10 field types** (short/long text, email, phone, number, dropdown, radio, checkbox, date, file), add/remove/reorder, required/optional, options + validation rules (min/max length, min/max value, regex, file types, max file size), server-side validation against the stored definitions
- [x] Ticket categories with per-category quantity, sale windows, max per order, hidden categories, overall max registrations, registration start/end windows, remaining seats shown publicly, atomic sold-out handling
- [x] Publishing: unique readable slug URL, public page without login, publish/unpublish/close/cancel/delete
- [x] Participant registration: all fields saved, unique registration ID (`EVT-XXXXXX`), downloadable **QR-code ticket** (PNG), confirmation page + ticket page, confirmation email (best-effort), one registration per email per event, check-in
- [x] Event management: per-event + per-category stats, seats remaining, **registrations-over-time chart**, participant search (name/email/phone), filter by category and date, CSV export
- [x] Admin panel (module 10): platform totals, all orgs/events, activate/deactivate orgs, takedown/restore events
- [x] Security: helmet, CORS allowlist (single frontend origin), rate limits on auth (20/15 min) and public routes, input validation client + server, generic 500s (no stack traces), upload type + 5 MB size validation
- [x] Responsive UI (390px mobile, 768px tablet, desktop) with loading/empty/error states

## Features skipped

None. All 9 core modules and all bonus items (admin panel, QR tickets,
drag-and-drop, 3 templates, registrations-over-time chart, file-upload form
fields, tests) are built and browser-tested.

## Known issues / limitations

- In-memory dev mode loses all data on server restart (only the demo seed
  returns). Use `MONGODB_URI` for persistence.
- Confirmation emails are only logged to the console unless Resend or SMTP
  is configured (sandbox mode by design; Ethereal is unreachable from this
  dev network, so it falls back to the console log).
- The app uses hash routing (`#/event/<slug>`, `#/ticket/<id>`), so
  navigating to a hash URL the page is already on is a no-op — the app
  re-fetches on reload instead. (The e2e suite accounts for this.)
- `/tmp` on the dev VM is a small tmpfs: each in-memory MongoDB start writes
  ~300 MB of data files there. The e2e runner and the index-check step point
  their servers at project-local temp dirs (`e2e/.tmp`, wiped per run) instead;
  a dev server still uses `/tmp` — clear stale `/tmp/mongo-mem-*` dirs before
  restarting if the disk fills up.

## Assumptions

- All registrations are free; ticket categories only control capacity and
  audience, never price.
- One registration per email per event (prevents spam on free events).
- Renaming an event does not change its public slug, so shared links keep
  working.
- Registration date filtering uses the participant's registration date
  (server time).
- The demo seed exists only in local dev mode; production starts empty.
- A ticket category cannot be deleted once it has sales — it is hidden
  instead (same rule as Eventbrite/Luma).
