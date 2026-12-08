# Browser Test Plan — Evently (Addon Shareware assignment)

**Aman's hard rule:** nothing is delivered or deployed until EVERY feature below
has passed a real browser test (headless Chromium, clicked through as a real
user would). API/curl checks alone do not count. Fix what breaks and re-test.

**Harness:** `e2e/` — Playwright (`playwright-core`) driving the system
Chromium binary, same pattern as `~/workspace/bolsehat/e2e/`. Runs against the
production build (`npm run build` + served `dist/` + API server on :5000).
Run: `node e2e/run.mjs` (subset: `node e2e/run.mjs <id> ...`).

**Result key:** PASS / FAIL (+ fix + re-test date). Fill in as tests run.

## Auth & org
| # | Feature | How tested | Result |
|---|---------|-----------|--------|
| A1 | Org signup (all fields, logo upload) | Fill signup form, submit, land on dashboard | |
| A2 | Signup validation errors (bad email, short password, duplicate email) | Submit invalid forms, check error text | |
| A3 | Login (valid + wrong password) | Login form, check dashboard / error | |
| A4 | Logout | Click logout, redirected to login/home | |
| A5 | Protected routes redirect when logged out | Visit /dashboard unauthenticated | |
| A6 | Cross-org isolation in UI (org B cannot see org A events) | Two accounts, try direct URL of other's event | |

## Dashboard
| # | Feature | How tested | Result |
|---|---------|-----------|--------|
| D1 | Stats cards (total events, active events, total registrations) | Seed data, compare with API counts | |
| D2 | Upcoming / past events lists | Create past + future events, check lists | |
| D3 | Recent registrations list | Register visitors, check list | |
| D4 | Create-event quick action | Click, wizard opens | |

## Event wizard (4 steps + preview)
| # | Feature | How tested | Result |
|---|---------|-----------|--------|
| W1 | Step 1 Basics (name, slug auto, summary, description, category, mode) | Fill + next | |
| W2 | Step 2 Date & venue (date/time, venue vs online URL) | Fill + next | |
| W3 | Step 3 Tickets (add/remove categories, quantities, sale window) | Add 2 categories + next | |
| W4 | Step 4 Registration form (default fields present) | Review + next | |
| W5 | Draft saves between steps (reload keeps progress) | Reload mid-wizard | |
| W6 | Review/preview step before publish | Preview renders public page | |
| W7 | Publish from wizard | Publish, public link works logged out | |

## Landing page builder
| # | Feature | How tested | Result |
|---|---------|-----------|--------|
| L1 | All 3 templates render (Modern / Classic / Minimal) | Switch template, preview each | |
| L2 | Add section | Add FAQ section, appears in preview | |
| L3 | Remove section | Remove section, gone from preview | |
| L4 | Reorder sections (up/down + drag-and-drop) | Move About below Schedule, check order | |
| L5 | Hide/show section | Hide Sponsors, absent in preview | |
| L6 | Edit section title/body/items | Edit About text, check preview | |
| L7 | Theme change (primary/secondary/background/font) | Change colors + font, check preview | |
| L8 | Banner/logo upload + image URL input | Upload banner, check public page | |
| L9 | Preview toggle (desktop + mobile viewport) | Preview in both widths | |

## Form builder
| # | Feature | How tested | Result |
|---|---------|-----------|--------|
| F1 | Every field type renders on public page (text, textarea, email, phone, number, dropdown, radio, checkbox, date, file) | Add one of each, open public page | |
| F2 | Add / remove custom field | Add "T-shirt size" dropdown, remove it | |
| F3 | Required vs optional toggle | Mark college required, submit empty | |
| F4 | Validation errors shown (required, bad email, bad phone, bad option) | Submit invalid, check messages | |
| F5 | Dropdown/radio/checkbox custom options | Add options, select on public page | |
| F6 | File upload field (upload a file on public page) | Attach file, submit, check stored | |

## Tickets & capacity
| # | Feature | How tested | Result |
|---|---------|-----------|--------|
| T1 | Multiple categories with quantities | Create General 2 / VIP 1 | |
| T2 | Remaining seats shown on public page | Check counts after registrations | |
| T3 | Sold-out state disables registration | Fill last seat, check button + message | |
| T4 | Registration window (not yet open / closed) | Set window in past/future, check message | |
| T5 | Event max-capacity sold out | Hit maxRegistrations: sold-out banner, no form; API still 409s | |
| T6 | Concurrency: 20 parallel requests, 1 seat left → exactly 1 success | Script + browser check of counts | |

## Public event page & registration
| # | Feature | How tested | Result |
|---|---------|-----------|--------|
| P1 | Public page loads logged out (all sections, theme) | Open /event/:slug in fresh context | |
| P2 | Register as visitor (happy path) | Fill form, submit, confirmation page | |
| P3 | Confirmation page shows registration ID + ticket + QR | Check page content | |
| P4 | QR ticket (visible, downloadable) | Check QR image + download button | |
| P5 | Duplicate email rejected | Register twice with same email | |
| P6 | Closed/unpublished event page states | Unpublish, check 404/message | |
| P7 | Confirmation email sent (sandbox log / Ethereal preview URL) | Check server log for mail record | |
| P8 | Event-cap sold out: banner shown, form never opens | Cap 1 event, fill it, open public page — banner visible, no Register button, no form | |
| P9 | Low stock: "Only X left!" shown, registration still works | 5-seat category, check badge, open form | |

## Event management dashboard
| # | Feature | How tested | Result |
|---|---------|-----------|--------|
| M1 | Per-event stats + per-category counts + seats remaining | Compare with API | |
| M2 | Registrations-over-time chart renders | Check chart with data | |
| M3 | Participant search (name / email / phone) | Search each, check results | |
| M4 | Filter by ticket category + date | Apply filters, check results | |
| M5 | CSV export downloads correct rows | Download, check header + rows | |
| M6 | Edit event / landing page / tickets from manage page | Edit + verify public page | |
| M7 | Close registrations / publish / unpublish / cancel / delete | Each action, verify state | |
| M8 | Check-in via QR / registration ID | Check in a registration | |

## Admin panel (bonus)
| # | Feature | How tested | Result |
|---|---------|-----------|--------|
| AD1 | Admin login | Login with seeded admin creds | |
| AD2 | Platform stats (orgs, events, registrations) | Compare with API | |
| AD3 | Org list + activate/deactivate | Deactivate org, its login fails | |
| AD4 | Take down event (admin) | Take down, public page hidden | |
| AD5 | Admin cannot be reached by org accounts | Org token on /admin → 401/redirect | |

## Responsive
| # | Feature | How tested | Result |
|---|---------|-----------|--------|
| R1 | Mobile viewport 390px: landing page, registration, dashboard usable | Emulate mobile, click through | |
| R2 | Tablet viewport 768px: no overflow / clipped buttons | Emulate tablet, check layout | |
| R3 | Desktop 1280px: full flow | Default viewport | |

## Regression
| # | Feature | How tested | Result |
|---|---------|-----------|--------|
| G1 | API E2E suite still green (`server/test-e2e.sh`) | Run script | |
| G2 | Concurrency script green | Run script | |
| G3 | Production build passes (`npm run build` client + server start) | Build + boot | |

## Security & integration pass (Aman's hard rule — on top of browser testing)
Nothing is delivered until every item below passes. Anything failing gets
fixed and re-tested. Record evidence (command / URL / log line) per item.

| # | Check | How tested | Result |
|---|-------|-----------|--------|
| S1 | Org isolation: org B cannot read org A's event (guessed ID) | curl GET event + registrations + CSV with B token → 404 | |
| S2 | Org isolation: org B cannot update/delete/publish org A's event | curl PUT/DELETE/publish with B token → 404 | |
| S3 | Org isolation: org B cannot see org A registrations in dashboard | Dashboard counts only own org | |
| S4 | JWT required on every protected route | curl each route without token → 401 | |
| S5 | Tampered/expired JWT rejected | curl with bad token → 401 | |
| S6 | Passwords bcrypt-hashed, never in responses | Check DB hash + grep API responses for passwordHash | |
| S7 | No secrets in code or git history | grep for secrets; `git log -p` scan; .env not tracked | |
| S8 | Input validation on every endpoint (bad input rejected, no crash) | Send bad JSON/types/ids to each endpoint → 400, server stays up | |
| S9 | Rate-limiting on auth routes | Rapid login attempts → 429 after limit | |
| S10 | Helmet headers + CORS allowlist (frontend origin only) | Check response headers; cross-origin request blocked | |
| S11 | Public routes expose only published events, no internal data | GET public event: no passwordHash, no other-org data, no counters beyond remaining | |
| S12 | No leaked stack traces / verbose errors in production | Trigger 500-path, check response body | |
| S13 | Upload validation (non-image rejected, size limit enforced) | Upload .exe / 10 MB file → 400 | |
| S14 | Admin routes require admin JWT (org token rejected) | curl admin endpoints with org token → 401/403 | |
| S15 | Deactivated org cannot log in, its events hidden publicly | Deactivate via admin, login → 403, public page → 404 | |
| E1 | Browser console clean on every page (no errors, no failed requests) | Playwright: collect console errors + failed requests per page | |
| E2 | Server logs clean during full browser run (no uncaught exceptions) | Check server stdout/stderr after e2e run | |
| E3 | No broken images / links | Playwright: check all img src + links resolve | |
| E4 | Every button/link/form does what it claims (no dead controls) | Click every control in browser run, verify effect | |
| E5 | No placeholder handlers / mock data pretending to be live | Grep client for TODO/mock/fake data; verify each screen loads from API | |
| E6 | Every screen wired to real API (auth, events, builder, form, tickets, public, registrations, dashboard, CSV, admin, QR) | Network log: each screen issues real API calls, data matches DB | |

