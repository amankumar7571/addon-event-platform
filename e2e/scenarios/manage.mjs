// Manage scenarios — split out of e2e/scenarios.mjs; code unchanged.
import { createEvent, futureDate, getPublicEvent, loginAs, publishedEvent, readFileSync, registerOrg, registerVisitor, todayStr, uniqueEmail } from './shared.mjs'

export const manageScenarios = [
  {
    id: 'm1',
    name: 'Manage page: stats, per-category counts, seats remaining',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'Manage Org', email: uniqueEmail('mgmt'), password: 'Test@1234' })
      const ev = await publishedEvent(org.token, {
        name: 'Manage Fest',
        tickets: [
          { name: 'General', description: 'General admission', quantity: 100 },
          { name: 'Student Pass', description: 'Student rate', quantity: 40 },
          { name: 'VIP', description: 'VIP access', quantity: 10 },
        ],
      })
      const pubData = await getPublicEvent(ev.slug)
      const general = pubData.availability.tickets.find((t) => t.name === 'General')
      const vip = pubData.availability.tickets.find((t) => t.name === 'VIP')
      await registerVisitor(ev.slug, { ticketCategoryId: general._id, values: { name: 'Gen One', email: uniqueEmail('g1'), phone: '+91 98765 00013' } })
      await registerVisitor(ev.slug, { ticketCategoryId: vip._id, values: { name: 'Vip One', email: uniqueEmail('v1'), phone: '+91 98765 00014' } })
      await loginAs(page, baseUrl, org.org.email, 'Test@1234')
      await page.goto(`${baseUrl}#/events/${ev._id}/manage`)
      await waitFor(async () => (await bodyText(page)).includes('Manage Fest'), { label: 'manage page loads' })
      const nums = await page.locator('.stat-num').allInnerTexts()
      if (nums[0] !== '2') throw new Error(`expected 2 total registrations, got ${nums.join(',')}`)
      await waitFor(async () => (await bodyText(page)).includes('1 registered'), { label: 'per-category counts shown' })
      await waitFor(async () => (await bodyText(page)).includes('Gen One'), { label: 'participant listed' })
      await waitFor(async () => (await bodyText(page)).includes('Vip One'), { label: 'VIP participant listed' })
    },
  },
  {
    id: 'm2',
    name: 'Manage page: registrations-over-time chart renders with data',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'Chart Org', email: uniqueEmail('chart'), password: 'Test@1234' })
      const ev = await publishedEvent(org.token, { name: 'Chart Fest' })
      const pubData = await getPublicEvent(ev.slug)
      const general = pubData.availability.tickets.find((t) => t.name === 'General')
      await registerVisitor(ev.slug, { ticketCategoryId: general._id, values: { name: 'Chart Person', email: uniqueEmail('cp'), phone: '+91 98765 00015' } })
      await loginAs(page, baseUrl, org.org.email, 'Test@1234')
      await page.goto(`${baseUrl}#/events/${ev._id}/manage`)
      await waitFor(async () => (await page.locator('svg').count()) > 0, { label: 'chart SVG present' })
      await waitFor(async () => (await bodyText(page)).includes('Registrations over time'), { label: 'chart heading' })
    },
  },
  {
    id: 'm3',
    name: 'Manage page: participant search by name finds one row',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'Search Org', email: uniqueEmail('search'), password: 'Test@1234' })
      const ev = await publishedEvent(org.token, { name: 'Search Fest' })
      const pubData = await getPublicEvent(ev.slug)
      const general = pubData.availability.tickets.find((t) => t.name === 'General')
      await registerVisitor(ev.slug, { ticketCategoryId: general._id, values: { name: 'Alice Search', email: uniqueEmail('alice'), phone: '+91 98765 00016' } })
      await registerVisitor(ev.slug, { ticketCategoryId: general._id, values: { name: 'Bob Other', email: uniqueEmail('bob'), phone: '+91 98765 00017' } })
      await loginAs(page, baseUrl, org.org.email, 'Test@1234')
      await page.goto(`${baseUrl}#/events/${ev._id}/manage`)
      // Type slowly, like a real user: each keystroke used to fire its own
      // load, and a stale broad response could overwrite the narrow one.
      await page.getByLabel('Search participants').pressSequentially('Alice', { delay: 60 })
      await page.getByRole('button', { name: 'Filter' }).click()
      await waitFor(async () => (await bodyText(page)).includes('Alice Search'), { label: 'Alice found' })
      // Filtering is async (debounced load + network): wait for Bob to
      // disappear instead of asserting instantly — the unfiltered list is
      // still on screen for a moment after the click.
      await waitFor(async () => !(await bodyText(page)).includes('Bob Other'), { label: 'Bob filtered out' })
    },
  },
  {
    id: 'm4',
    name: 'Manage page: filter by ticket category and by date',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'Filter Org', email: uniqueEmail('filter'), password: 'Test@1234' })
      const ev = await publishedEvent(org.token, {
        name: 'Filter Fest',
        tickets: [
          { name: 'General', description: 'General admission', quantity: 100 },
          { name: 'Student Pass', description: 'Student rate', quantity: 40 },
          { name: 'VIP', description: 'VIP access', quantity: 10 },
        ],
      })
      const pubData = await getPublicEvent(ev.slug)
      const general = pubData.availability.tickets.find((t) => t.name === 'General')
      const vip = pubData.availability.tickets.find((t) => t.name === 'VIP')
      await registerVisitor(ev.slug, { ticketCategoryId: general._id, values: { name: 'Gen Filter', email: uniqueEmail('gf'), phone: '+91 98765 00018' } })
      await registerVisitor(ev.slug, { ticketCategoryId: vip._id, values: { name: 'Vip Filter', email: uniqueEmail('vf'), phone: '+91 98765 00019' } })
      await loginAs(page, baseUrl, org.org.email, 'Test@1234')
      await page.goto(`${baseUrl}#/events/${ev._id}/manage`)
      await page.getByLabel('Filter by category').selectOption('VIP')
      await page.getByRole('button', { name: 'Filter' }).click()
      await waitFor(async () => (await bodyText(page)).includes('Vip Filter'), { label: 'VIP filter shows VIP' })
      // Filtering is async: wait for General to disappear instead of
      // asserting instantly — the unfiltered list is still on screen for
      // a moment after the click.
      await waitFor(async () => !(await bodyText(page)).includes('Gen Filter'), { label: 'category filter excludes General' })
      await page.getByLabel('Filter by category').selectOption('')
      await page.getByLabel('Filter by date').fill(todayStr())
      await page.getByRole('button', { name: 'Filter' }).click()
      await waitFor(async () => (await bodyText(page)).includes('Vip Filter') && (await bodyText(page)).includes('Gen Filter'), { label: 'today filter shows both' })
      await page.getByLabel('Filter by date').fill(futureDate(30))
      await page.getByRole('button', { name: 'Filter' }).click()
      await waitFor(async () => (await bodyText(page)).includes('No participants yet'), { label: 'future date filter shows none' })
    },
  },
  {
    id: 'm5',
    name: 'Manage page: CSV export downloads correct rows',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'Csv Org', email: uniqueEmail('csv'), password: 'Test@1234' })
      const ev = await publishedEvent(org.token, { name: 'Csv Fest' })
      const pubData = await getPublicEvent(ev.slug)
      const general = pubData.availability.tickets.find((t) => t.name === 'General')
      await registerVisitor(ev.slug, { ticketCategoryId: general._id, values: { name: 'Csv Person', email: uniqueEmail('csvp'), phone: '+91 98765 00020' } })
      await loginAs(page, baseUrl, org.org.email, 'Test@1234')
      await page.goto(`${baseUrl}#/events/${ev._id}/manage`)
      await waitFor(async () => (await bodyText(page)).includes('Csv Person'), { label: 'participant listed' })
      const downloadPromise = page.waitForEvent('download')
      await page.getByRole('button', { name: /Export CSV/ }).click()
      const download = await downloadPromise
      const content = readFileSync(await download.path(), 'utf8')
      if (!content.includes('Registration ID') || !content.includes('Csv Person')) {
        throw new Error(`CSV content wrong: ${content.slice(0, 200)}`)
      }
      // No duplicate columns: the default form's Full Name / Email / Phone
      // must not repeat the core Name / Email / Phone columns.
      const header = content.split('\n')[0].split(',').map((c) => c.trim())
      for (const col of ['Email', 'Phone']) {
        const n = header.filter((c) => c === col).length
        if (n !== 1) throw new Error(`CSV header has ${n} "${col}" columns: ${header.join(',')}`)
      }
      if (header.includes('Full Name')) throw new Error(`CSV header repeats the name column: ${header.join(',')}`)
    },
  },
  {
    id: 'm6',
    name: 'Manage page: edit event from manage saves details',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'EditGo Org', email: uniqueEmail('editgo'), password: 'Test@1234' })
      const ev = await createEvent(org.token, { name: 'EditGo Fest' })
      await loginAs(page, baseUrl, org.org.email, 'Test@1234')
      await page.goto(`${baseUrl}#/events/${ev._id}/manage`)
      await page.getByRole('link', { name: 'Edit event' }).click()
      await waitFor(async () => (await bodyText(page)).includes('Edit event'), { label: 'edit page opens' })
      await page.locator('#e-desc').fill('Updated description from the manage flow.')
      await page.getByRole('button', { name: 'Save details' }).click()
      await waitFor(async () => (await bodyText(page)).includes('Details saved'), { label: 'details saved' })
    },
  },
  {
    id: 'm7',
    name: 'Manage page: close, publish, unpublish, cancel, delete all work',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'Acts Org', email: uniqueEmail('acts'), password: 'Test@1234' })
      const ev = await publishedEvent(org.token, { name: 'Acts Fest' })
      await loginAs(page, baseUrl, org.org.email, 'Test@1234')
      await page.goto(`${baseUrl}#/events/${ev._id}/manage`)
      const status = () => page.locator('.page-head .badge').first().innerText()
      await waitFor(async () => (await status()) === 'Published', { label: 'starts published' })
      await page.getByRole('button', { name: 'Close registrations' }).click()
      await waitFor(async () => (await status()) === 'Closed', { label: 'closed' })
      await page.getByRole('button', { name: 'Publish' }).first().click()
      await waitFor(async () => (await status()) === 'Published', { label: 're-published' })
      await page.getByRole('button', { name: 'Unpublish' }).click()
      await waitFor(async () => (await status()) === 'Unpublished', { label: 'unpublished' })
      await page.getByRole('button', { name: 'Publish' }).first().click()
      await waitFor(async () => (await status()) === 'Published', { label: 'published again' })
      await page.getByRole('button', { name: 'Cancel event' }).click()
      await page.getByRole('button', { name: 'Cancel event', exact: true }).last().click()
      await waitFor(async () => (await status()) === 'Cancelled', { label: 'cancelled' })
      await page.getByRole('button', { name: 'Delete event' }).click()
      await page.getByRole('button', { name: 'Delete forever' }).click()
      await page.waitForURL(/dashboard/)
      await waitFor(async () => !(await bodyText(page)).includes('Acts Fest'), { label: 'deleted event gone from dashboard' })
    },
  },
  {
    id: 'm8',
    name: 'Manage page: check-in marks registration, ticket page shows it',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'Checkin Org', email: uniqueEmail('checkin'), password: 'Test@1234' })
      const ev = await publishedEvent(org.token, { name: 'Checkin Fest' })
      const pubData = await getPublicEvent(ev.slug)
      const general = pubData.availability.tickets.find((t) => t.name === 'General')
      const reg = await registerVisitor(ev.slug, { ticketCategoryId: general._id, values: { name: 'Checkin Person', email: uniqueEmail('cip'), phone: '+91 98765 00021' } })
      await loginAs(page, baseUrl, org.org.email, 'Test@1234')
      await page.goto(`${baseUrl}#/events/${ev._id}/manage`)
      await waitFor(async () => (await bodyText(page)).includes('Checkin Person'), { label: 'participant listed' })
      await page.getByRole('button', { name: 'Check in' }).first().click()
      await waitFor(async () => (await bodyText(page)).includes('checked in'), { label: 'check-in confirmed' })
      // The row itself must show the check-in timestamp at once (optimistic
      // update), not only after a slow reload.
      await waitFor(async () => (await bodyText(page)).includes('✓'), { label: 'check-in timestamp visible at once' })
      await page.goto(`${baseUrl}#/ticket/${reg.registration.registrationId}`)
      await waitFor(async () => (await bodyText(page)).includes('Checked in at'), { label: 'ticket page shows check-in' })
    },
  },
];
