// Tickets scenarios — split out of e2e/scenarios.mjs; code unchanged.
import { apiBase, createEvent, getPublicEvent, openRegistrationForm, publishEvent, registerOrg, registerVisitor, uniqueEmail, updateEvent } from './shared.mjs'

export const ticketsScenarios = [
  {
    id: 't1',
    name: 'Public page shows multiple ticket categories with remaining seats',
    async run(page, baseUrl, { waitFor, bodyText }) {
      await page.goto(`${baseUrl}#/event/techfest-2027`)
      for (const name of ['General', 'Student Pass', 'VIP']) {
        await waitFor(async () => (await bodyText(page)).includes(name), { label: `${name} ticket shown` })
      }
      await waitFor(async () => (await bodyText(page)).includes('seats left'), { label: 'remaining seats shown' })
    },
  },
  {
    id: 't2',
    name: 'Remaining seats drop after a registration',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const before = await getPublicEvent('techfest-2027')
      const generalBefore = before.availability.tickets.find((t) => t.name === 'General').remaining
      await openRegistrationForm(page, baseUrl, 'techfest-2027', 'General')
      await page.getByLabel('Full Name').fill('Seat Counter')
      await page.getByLabel('Email').fill(uniqueEmail('seat'))
      await page.getByLabel('Phone').fill('+91 98765 00006')
      await page.getByRole('button', { name: /Confirm registration/ }).click()
      await waitFor(async () => (await bodyText(page)).includes("registered!"), { label: 'registered' })
      // Same hash URL again: goto would be a no-op in the hash router, so
      // reload to re-fetch the public page with the new seat count.
      await page.reload()
      await waitFor(async () => (await bodyText(page)).includes(`${generalBefore - 1} seats left`), { label: 'remaining dropped by 1' })
    },
  },
  {
    id: 't3',
    name: 'Sold-out category shows Sold out and cannot be selected',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'Sold Org', email: uniqueEmail('sold'), password: 'Test@1234' })
      const ev = await createEvent(org.token, { name: 'Sold Fest' })
      await updateEvent(org.token, ev._id, { tickets: [{ name: 'VIP', description: 'Only seat', quantity: 1 }] })
      await publishEvent(org.token, ev._id)
      const pubData = await getPublicEvent(ev.slug)
      const vip = pubData.availability.tickets.find((t) => t.name === 'VIP')
      await registerVisitor(ev.slug, { ticketCategoryId: vip._id, values: { name: 'First', email: uniqueEmail('first'), phone: '+91 98765 00007' } })
      await page.goto(`${baseUrl}#/event/${ev.slug}`)
      await waitFor(async () => (await bodyText(page)).includes('Sold out'), { label: 'sold out shown' })
      await page.locator('.ticket-card', { hasText: 'VIP' }).first().click()
      await page.waitForTimeout(500)
      if ((await page.getByRole('button', { name: 'Register now' }).count()) > 0) {
        throw new Error('sold-out ticket could still be selected')
      }
    },
  },
  {
    id: 't4',
    name: 'Registration window: not-yet-open and closed messages',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'Window Org', email: uniqueEmail('win'), password: 'Test@1234' })
      const future = new Date(Date.now() + 86400000).toISOString()
      const ev = await createEvent(org.token, { name: 'Window Fest', registrationStart: future })
      await publishEvent(org.token, ev._id)
      await page.goto(`${baseUrl}#/event/${ev.slug}`)
      await waitFor(async () => (await bodyText(page)).includes('Registrations have not started yet'), { label: 'not-yet-open message' })
      const past = new Date(Date.now() - 86400000).toISOString()
      await updateEvent(org.token, ev._id, { registrationStart: null, registrationEnd: past })
      await page.reload()
      await waitFor(async () => (await bodyText(page)).includes('Registrations have closed'), { label: 'closed message' })
    },
  },
  {
    id: 't5',
    name: 'Event max-capacity sells out the whole event',
    // New behaviour (the old version of this test documented the opposite):
    // the public page shows the sold-out state up front from the
    // already-fetched availability data, and the form never opens — a
    // visitor cannot start a registration that can only fail. The atomic
    // server-side 409 guard stays the true enforcement, so this test also
    // proves it directly at the API level: a registration attempt after
    // the cap is hit still answers 409 "This event just sold out."
    viewport: { width: 1280, height: 800 },
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'Cap Org', email: uniqueEmail('cap'), password: 'Test@1234' })
      const ev = await createEvent(org.token, { name: 'Cap Fest', maxRegistrations: 1 })
      await publishEvent(org.token, ev._id)
      const pubData = await getPublicEvent(ev.slug)
      const general = pubData.availability.tickets.find((t) => t.name === 'General')
      await registerVisitor(ev.slug, { ticketCategoryId: general._id, values: { name: 'Only One', email: uniqueEmail('only'), phone: '+91 98765 00008' } })
      // Fresh context here — no prior navigation, so goto (not reload).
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
      // Server-side guard still enforces it: direct API attempt -> 409.
      let apiError = ''
      try {
        await registerVisitor(ev.slug, { ticketCategoryId: general._id, values: { name: 'Too Late', email: uniqueEmail('late'), phone: '+91 98765 00009' } })
      } catch (e) {
        apiError = e.message
      }
      if (!apiError.includes('This event just sold out')) {
        throw new Error(`expected API 409 "This event just sold out", got: ${apiError || 'no error (registration succeeded!)'}`)
      }
    },
  },
  {
    id: 't6',
    name: 'Concurrency: 20 parallel requests, 1 seat — exactly 1 succeeds',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'Race Org', email: uniqueEmail('race'), password: 'Test@1234' })
      const ev = await createEvent(org.token, { name: 'Race Fest' })
      await updateEvent(org.token, ev._id, { tickets: [{ name: 'VIP', description: 'Only seat', quantity: 1 }] })
      await publishEvent(org.token, ev._id)
      const pubData = await getPublicEvent(ev.slug)
      const vip = pubData.availability.tickets.find((t) => t.name === 'VIP')
      const attempts = await Promise.all(
        Array.from({ length: 20 }, (_, i) =>
          fetch(`${apiBase()}/public/events/${ev.slug}/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ticketCategoryId: vip._id,
              values: { name: `Racer ${i}`, email: uniqueEmail(`racer${i}`), phone: `+91 98765 100${String(i).padStart(2, '0')}` },
            }),
          }).then((r) => r.status)
        )
      )
      const ok = attempts.filter((s) => s === 201).length
      const soldOut = attempts.filter((s) => s === 409).length
      if (ok !== 1 || soldOut !== 19) throw new Error(`expected 1x201 + 19x409, got ${ok}x201 + ${soldOut}x409 (${attempts.join(',')})`)
      await page.goto(`${baseUrl}#/event/${ev.slug}`)
      await waitFor(async () => (await bodyText(page)).includes('Sold out'), { label: 'public page shows sold out after race' })
    },
  },
  {
    id: 't7',
    name: 'Ticket sale windows and hidden categories are enforced publicly',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'Sale Org', email: uniqueEmail('sale'), password: 'Test@1234' })
      const ev = await createEvent(org.token, { name: 'Sale Fest' })
      const future = new Date(Date.now() + 86400000).toISOString()
      await updateEvent(org.token, ev._id, {
        tickets: [
          { name: 'Secret', description: 'Hidden category', quantity: 10, isHidden: true },
          { name: 'Early', description: 'Starts tomorrow', quantity: 10, saleStartsAt: future },
          { name: 'General', description: 'General admission', quantity: 100 },
        ],
      })
      await publishEvent(org.token, ev._id)
      const pubData = await getPublicEvent(ev.slug)
      const early = pubData.availability.tickets.find((t) => t.name === 'Early')
      // Server-side: a direct API attempt for the not-yet-open ticket -> 403.
      let apiError = ''
      try {
        await registerVisitor(ev.slug, { ticketCategoryId: early._id, values: { name: 'Too Early', email: uniqueEmail('early'), phone: '+91 98765 00022' } })
      } catch (e) {
        apiError = e.message
      }
      if (!apiError.includes('have not started')) {
        throw new Error(`expected 403 "have not started", got: ${apiError || 'no error (registration succeeded!)'}`)
      }
      // Public page: the hidden category never renders; the future one
      // shows its start time and cannot be selected.
      await page.goto(`${baseUrl}#/event/${ev.slug}`)
      await waitFor(async () => (await bodyText(page)).includes('General'), { label: 'public page loads' })
      if ((await bodyText(page)).includes('Secret')) throw new Error('hidden ticket category is visible on the public page')
      await waitFor(async () => (await bodyText(page)).includes('Sales start'), { label: 'future sale start shown' })
      await page.locator('.ticket-card', { hasText: 'Early' }).first().click()
      await page.waitForTimeout(400)
      if ((await page.getByRole('button', { name: 'Register now' }).count()) > 0) {
        throw new Error('not-yet-open ticket could be selected')
      }
      // The open category is still pickable.
      await page.locator('.ticket-card', { hasText: 'General' }).first().click()
      await waitFor(async () => (await page.getByRole('button', { name: 'Register now' }).count()) > 0, { label: 'open ticket selectable' })
    },
  },
];
