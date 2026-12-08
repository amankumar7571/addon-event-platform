// Public scenarios — split out of e2e/scenarios.mjs; code unchanged.
import { apiBase, getPublicEvent, openRegistrationForm, publishedEvent, readFileSync, registerOrg, registerVisitor, uniqueEmail } from './shared.mjs'

export const publicScenarios = [
  {
    id: 'p1',
    name: 'Public page loads logged out with all sections and tickets',
    async run(page, baseUrl, { waitFor, bodyText }) {
      await page.goto(`${baseUrl}#/event/techfest-2027`)
      for (const text of ['TechFest 2027', 'About the Event', 'Event Schedule', 'Speakers & Guests', 'Frequently Asked Questions', 'Tickets']) {
        await waitFor(async () => (await bodyText(page)).includes(text), { label: `"${text}" on public page` })
      }
    },
  },
  {
    id: 'p2',
    name: 'Register as visitor: happy path with confirmation page',
    async run(page, baseUrl, { waitFor, bodyText }) {
      await openRegistrationForm(page, baseUrl, 'techfest-2027', 'General')
      await page.getByLabel('Full Name').fill('Happy Visitor')
      await page.getByLabel('Email').fill(uniqueEmail('happy'))
      await page.getByLabel('Phone').fill('+91 98765 00009')
      await page.getByLabel('College / University').fill('KIET Ghaziabad')
      await page.getByRole('button', { name: /Confirm registration/ }).click()
      await waitFor(async () => (await bodyText(page)).includes("registered!"), { label: 'confirmation page' })
      await waitFor(async () => (await bodyText(page)).includes('EVT-'), { label: 'registration ID shown' })
      await waitFor(async () => (await page.locator('.qr-box img').count()) > 0, { label: 'QR code shown' })
    },
  },
  {
    id: 'p3',
    name: 'Ticket page loads by registration ID with QR',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const pubData = await getPublicEvent('techfest-2027')
      const general = pubData.availability.tickets.find((t) => t.name === 'General')
      const reg = await registerVisitor('techfest-2027', { ticketCategoryId: general._id, values: { name: 'Ticket Viewer', email: uniqueEmail('tv'), phone: '+91 98765 00010' } })
      await page.goto(`${baseUrl}#/ticket/${reg.registration.registrationId}`)
      // The eyebrow reads "Your ticket" in the DOM but renders uppercased
      // via CSS text-transform, so innerText returns "YOUR TICKET" — check
      // the event name + registration ID instead.
      await waitFor(async () => (await bodyText(page)).includes('TechFest 2027'), { label: 'ticket page heading' })
      await waitFor(async () => (await bodyText(page)).includes(reg.registration.registrationId), { label: 'registration ID on ticket' })
      await waitFor(async () => (await page.locator('.qr-box img').count()) > 0, { label: 'QR on ticket page' })
    },
  },
  {
    id: 'p4',
    name: 'QR ticket downloads as a PNG file',
    async run(page, baseUrl, { waitFor, bodyText }) {
      await openRegistrationForm(page, baseUrl, 'techfest-2027', 'General')
      await page.getByLabel('Full Name').fill('Download Tester')
      await page.getByLabel('Email').fill(uniqueEmail('dl'))
      await page.getByLabel('Phone').fill('+91 98765 00011')
      await page.getByRole('button', { name: /Confirm registration/ }).click()
      await waitFor(async () => (await bodyText(page)).includes("registered!"), { label: 'confirmation page' })
      const downloadPromise = page.waitForEvent('download')
      await page.getByRole('button', { name: /Download ticket/ }).click()
      const download = await downloadPromise
      const file = await download.path()
      const buf = readFileSync(file)
      if (!buf.slice(1, 4).toString().includes('PNG')) throw new Error('downloaded ticket is not a PNG')
      if (!download.suggestedFilename().startsWith('ticket-EVT-')) throw new Error(`unexpected filename: ${download.suggestedFilename()}`)
    },
  },
  {
    id: 'p5',
    name: 'Duplicate email is rejected on the public form',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const email = uniqueEmail('dup')
      const registerOnce = async () => {
        await openRegistrationForm(page, baseUrl, 'techfest-2027', 'General')
        await page.getByLabel('Full Name').fill('Dup Tester')
        await page.getByLabel('Email').fill(email)
        await page.getByLabel('Phone').fill('+91 98765 00012')
        await page.getByRole('button', { name: /Confirm registration/ }).click()
      }
      await registerOnce()
      await waitFor(async () => (await bodyText(page)).includes("registered!"), { label: 'first registration ok' })
      await registerOnce()
      await waitFor(async () => (await bodyText(page)).includes('already registered'), { label: 'duplicate rejected' })
    },
  },
  {
    id: 'p6',
    name: 'Unpublished event 404s publicly; closed event shows closed state',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'State Org', email: uniqueEmail('state'), password: 'Test@1234' })
      const ev = await publishedEvent(org.token, { name: 'State Fest' })
      await page.goto(`${baseUrl}#/event/${ev.slug}`)
      await waitFor(async () => (await bodyText(page)).includes('State Fest'), { label: 'published page loads' })
      // Unpublish via API.
      await fetch(`${apiBase()}/org/events/${ev._id}/unpublish`, { method: 'POST', headers: { Authorization: `Bearer ${org.token}` } })
      await page.reload()
      await waitFor(async () => (await bodyText(page)).includes('Event not found'), { label: 'unpublished 404s' })
      // Publish then close.
      await fetch(`${apiBase()}/org/events/${ev._id}/publish`, { method: 'POST', headers: { Authorization: `Bearer ${org.token}` } })
      await fetch(`${apiBase()}/org/events/${ev._id}/close`, { method: 'POST', headers: { Authorization: `Bearer ${org.token}` } })
      await page.reload()
      await waitFor(async () => (await bodyText(page)).includes('Registration is currently closed'), { label: 'closed state shown' })
    },
  },
  {
    id: 'p7',
    name: 'Confirmation email reached the sandbox mailer (server log)',
    async run(page, baseUrl) {
      // Earlier scenarios registered visitors; the API server logs every
      // confirmation email to e2e/api-server.log (sandbox mode in dev).
      const log = readFileSync(new URL('../api-server.log', import.meta.url), 'utf8')
      if (!log.includes('[mail sandbox]') && !log.includes('Ethereal preview')) {
        throw new Error('no confirmation email record in the API server log')
      }
    },
  },
  {
    id: 'p8',
    name: 'Event-cap sold out: banner shown, registration form never opens',
    async run(page, baseUrl, { waitFor, bodyText }) {
      // Cap of 1, ticket categories still have seats — the cap is what is
      // sold out. Before the fix the form opened and only failed with a
      // 409 on submit; now the page must say sold out up front.
      const org = await registerOrg({ name: 'Cap Org', email: uniqueEmail('cap'), password: 'Test@1234' })
      const ev = await publishedEvent(org.token, { name: 'Cap Fest', maxRegistrations: 1 })
      const pubData = await getPublicEvent(ev.slug)
      const general = pubData.availability.tickets.find((t) => t.name === 'General')
      await registerVisitor(ev.slug, { ticketCategoryId: general._id, values: { name: 'First Visitor', email: uniqueEmail('cap1'), phone: '+91 98765 00020' } })
      await page.goto(`${baseUrl}#/event/${ev.slug}`)
      await waitFor(async () => (await page.locator('[data-testid="sold-out-banner"]').count()) > 0, { label: 'sold-out banner shown' })
      await waitFor(async () => (await bodyText(page)).includes('Sold out'), { label: 'sold-out text on page' })
      // The ticket card is unclickable and no Register button appears.
      await page.locator('.ticket-card', { hasText: 'General' }).first().click()
      await page.waitForTimeout(400)
      if ((await page.getByRole('button', { name: 'Register now' }).count()) > 0) {
        throw new Error('Register button shown for a sold-out event')
      }
      if ((await page.locator('#register-form').count()) > 0) {
        throw new Error('registration form rendered for a sold-out event')
      }
    },
  },
  {
    id: 'p9',
    name: 'Low stock: "Only X left!" shown, registration still works',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'Low Org', email: uniqueEmail('low'), password: 'Test@1234' })
      const ev = await publishedEvent(org.token, {
        name: 'Low Fest',
        tickets: [{ name: 'General', description: 'GA', price: 0, quantity: 5, maxPerOrder: 5 }],
      })
      await page.goto(`${baseUrl}#/event/${ev.slug}`)
      await waitFor(async () => (await page.locator('[data-testid="low-stock"]').count()) > 0, { label: 'low-stock badge shown' })
      await waitFor(async () => (await bodyText(page)).includes('Only 5 left!'), { label: '"Only 5 left!" text' })
      // Low stock must NOT block registration — the form still opens.
      await page.locator('.ticket-card', { hasText: 'General' }).first().click()
      await page.getByRole('button', { name: 'Register now' }).click()
      await waitFor(async () => (await page.locator('#register-form').count()) > 0, { label: 'registration form opens' })
    },
  },
];
