// Dashboard scenarios — split out of e2e/scenarios.mjs; code unchanged.
import { DEMO_ORG, createEvent, futureDate, getPublicEvent, loginAs, publishedEvent, registerOrg, registerVisitor, uniqueEmail } from './shared.mjs'

export const dashboardScenarios = [
  {
    id: 'd1',
    name: 'Dashboard stats match real data (2 events, 1 active, 2 registrations)',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'Stats Org', email: uniqueEmail('stats'), password: 'Test@1234' })
      await createEvent(org.token, { name: 'Draft Event' })
      const pub = await publishedEvent(org.token, { name: 'Live Event' })
      const pubData = await getPublicEvent(pub.slug)
      const general = pubData.availability.tickets.find((t) => t.name === 'General')
      await registerVisitor(pub.slug, { ticketCategoryId: general._id, values: { name: 'One', email: uniqueEmail('r1'), phone: '+91 98765 00001' } })
      await registerVisitor(pub.slug, { ticketCategoryId: general._id, values: { name: 'Two', email: uniqueEmail('r2'), phone: '+91 98765 00002' } })
      await loginAs(page, baseUrl, org.org.email, 'Test@1234')
      await waitFor(async () => (await page.locator('.stat-num').count()) === 3, { label: 'stat cards rendered' })
      const nums = await page.locator('.stat-num').allInnerTexts()
      if (nums.join(',') !== '2,1,2') throw new Error(`expected stats 2,1,2 got ${nums.join(',')}`)
    },
  },
  {
    id: 'd2',
    name: 'Dashboard splits upcoming and past events',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'When Org', email: uniqueEmail('when'), password: 'Test@1234' })
      await createEvent(org.token, { name: 'Future Fest', date: futureDate(20) })
      await createEvent(org.token, { name: 'Past Fest', date: futureDate(-10) })
      await loginAs(page, baseUrl, org.org.email, 'Test@1234')
      await waitFor(async () => (await bodyText(page)).includes('Future Fest'), { label: 'upcoming event listed' })
      await waitFor(async () => (await bodyText(page)).includes('Past Fest'), { label: 'past event listed' })
    },
  },
  {
    id: 'd3',
    name: 'Dashboard shows recent registrations',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'Recent Org', email: uniqueEmail('recent'), password: 'Test@1234' })
      const pub = await publishedEvent(org.token, { name: 'Recent Live' })
      const pubData = await getPublicEvent(pub.slug)
      const general = pubData.availability.tickets.find((t) => t.name === 'General')
      await registerVisitor(pub.slug, { ticketCategoryId: general._id, values: { name: 'Recent Person', email: uniqueEmail('rp'), phone: '+91 98765 00003' } })
      await loginAs(page, baseUrl, org.org.email, 'Test@1234')
      await waitFor(async () => (await bodyText(page)).includes('Recent Person'), { label: 'recent registration on dashboard' })
    },
  },
  {
    id: 'd4',
    name: 'Create-event quick action opens the wizard',
    async run(page, baseUrl, { waitFor, bodyText }) {
      await loginAs(page, baseUrl, DEMO_ORG.email, DEMO_ORG.password)
      await page.getByRole('link', { name: '+ Create event' }).click()
      await waitFor(async () => (await bodyText(page)).includes('Create an event'), { label: 'wizard opens' })
    },
  },
];
