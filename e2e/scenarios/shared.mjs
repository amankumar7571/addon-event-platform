// Browser scenarios for the Evently e2e runner — the full BROWSER_TESTS.md
// checklist. Each scenario gets a FRESH browser context (empty
// localStorage) and runs against the production build served by the runner.
// Selectors use accessible roles / labels / visible text. Test data is
// created through the real API (helpers.mjs) so scenarios stay independent;
// the browser then verifies the UI end to end.

import { readFileSync, writeFileSync } from 'node:fs'
import {
  apiBase,
  uniqueEmail,
  registerOrg,
  loginOrg,
  createEvent,
  updateEvent,
  publishEvent,
  getPublicEvent,
  registerVisitor,
} from '../helpers.mjs'

// 1x1 transparent PNG for file-upload tests (banner/logo/field uploads).
const PNG_PATH = '/tmp/e2e-test.png'
writeFileSync(
  PNG_PATH,
  Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
)

const DEMO_ORG = { email: 'test@evently.demo', password: 'Test@1234' }
const DEMO_ADMIN = { email: 'admin@evently.demo', password: 'Admin@1234' }

function futureDate(days) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}
function todayStr() {
  return new Date().toISOString().slice(0, 10)
}

async function loginAs(page, baseUrl, email, password) {
  await page.goto(`${baseUrl}#/login`)
  await page.locator('#login-email').fill(email)
  await page.locator('#login-password').fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.waitForURL(/dashboard/)
}

async function adminLoginAs(page, baseUrl) {
  await page.goto(`${baseUrl}#/admin/login`)
  // Demo credentials are documented in the README, not shown in the UI.
  await page.locator('#admin-email').fill('admin@evently.demo')
  await page.locator('#admin-password').fill('Admin@1234')
  await page.getByRole('button', { name: 'Sign in as admin' }).click()
  await page.waitForURL(/admin/)
}

// Fresh org + published event (default tickets General 100) via the API.
// Pass overrides.tickets (e.g. General/Student/VIP) to set categories
// before publishing — the default is General only.
async function publishedEvent(token, overrides = {}) {
  const { tickets, ...fields } = overrides
  const ev = await createEvent(token, fields)
  if (tickets) await updateEvent(token, ev._id, { tickets })
  await publishEvent(token, ev._id)
  return ev
}

// Open a published event's public page and start a registration for the
// named ticket category. Leaves the form open. Only reload when the page
// is ALREADY on this event: the app is a hash router, so navigating to a
// hash URL the page is already on is a no-op — a repeat visit would show
// the stale (confirmation) view instead of the public page. A blind
// reload after every goto would abort the page's own in-flight fetch.
async function openRegistrationForm(page, baseUrl, slug, ticketName) {
  const url = `${baseUrl}#/event/${slug}`
  if (page.url() === url) await page.reload()
  else await page.goto(url)
  await page.locator('.ticket-card', { hasText: ticketName }).first().click()
  await page.getByRole('button', { name: 'Register now' }).click()
}

// Re-exported for the per-area scenario files (they import from here).
export {
  apiBase, uniqueEmail, registerOrg, loginOrg, createEvent, updateEvent,
  publishEvent, getPublicEvent, registerVisitor,
  PNG_PATH, DEMO_ORG, DEMO_ADMIN,
  futureDate, todayStr, loginAs, adminLoginAs, publishedEvent, openRegistrationForm,
  readFileSync, writeFileSync,
};
