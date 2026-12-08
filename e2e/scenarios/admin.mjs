// Admin scenarios — split out of e2e/scenarios.mjs; code unchanged.
import { DEMO_ORG, adminLoginAs, loginAs, loginOrg, registerOrg, uniqueEmail } from './shared.mjs'

export const adminScenarios = [
  {
    id: 'ad1',
    name: 'Admin login works with demo credentials',
    async run(page, baseUrl, { waitFor, bodyText }) {
      await adminLoginAs(page, baseUrl)
      await waitFor(async () => (await bodyText(page)).includes('Admin panel'), { label: 'admin panel loads' })
      await waitFor(async () => (await bodyText(page)).includes('Organisations'), { label: 'orgs section' })
    },
  },
  {
    id: 'ad2',
    name: 'Admin stats show platform totals',
    async run(page, baseUrl, { waitFor, bodyText }) {
      await adminLoginAs(page, baseUrl)
      for (const label of ['Organisations', 'Total events', 'Registrations']) {
        await waitFor(async () => (await bodyText(page)).includes(label), { label: `${label} stat shown` })
      }
      const nums = await page.locator('.stat-num').allInnerTexts()
      if (nums.some((n) => Number(n) < 1)) throw new Error(`admin stats unexpectedly zero: ${nums.join(',')}`)
    },
  },
  {
    id: 'ad3',
    name: 'Admin can deactivate an org (login fails) and reactivate it',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'Deact Org', email: uniqueEmail('deact'), password: 'Test@1234' })
      await adminLoginAs(page, baseUrl)
      const row = page.getByRole('row', { name: 'Deact Org' })
      await row.getByRole('button', { name: 'Deactivate' }).click()
      await waitFor(async () => (await row.getByRole('button', { name: 'Activate' }).count()) > 0, { label: 'org deactivated' })
      let failed = false
      try {
        await loginOrg(org.org.email, 'Test@1234')
      } catch {
        failed = true
      }
      if (!failed) throw new Error('deactivated org could still log in')
      await row.getByRole('button', { name: 'Activate' }).click()
      await waitFor(async () => (await row.getByRole('button', { name: 'Deactivate' }).count()) > 0, { label: 'org reactivated' })
      await loginOrg(org.org.email, 'Test@1234')
    },
  },
  {
    id: 'ad4',
    name: 'Admin takedown hides the event publicly, restore brings it back',
    async run(page, baseUrl, { waitFor, bodyText }) {
      await adminLoginAs(page, baseUrl)
      const row = page.getByRole('row', { name: 'TechFest 2027' })
      await row.getByRole('button', { name: 'Takedown' }).click()
      await waitFor(async () => (await row.getByRole('button', { name: 'Restore' }).count()) > 0, { label: 'taken down' })
      await page.goto(`${baseUrl}#/event/techfest-2027`)
      await waitFor(async () => (await bodyText(page)).includes('Event not found'), { label: 'taken-down event hidden' })
      await page.goto(`${baseUrl}#/admin`)
      const row2 = page.getByRole('row', { name: 'TechFest 2027' })
      await row2.getByRole('button', { name: 'Restore' }).click()
      await waitFor(async () => (await row2.getByRole('button', { name: 'Takedown' }).count()) > 0, { label: 'restored' })
      await page.goto(`${baseUrl}#/event/techfest-2027`)
      await waitFor(async () => (await bodyText(page)).includes('TechFest 2027'), { label: 'event public again' })
    },
  },
  {
    id: 'ad5',
    name: 'Org account is redirected away from the admin panel',
    async run(page, baseUrl, { waitFor, bodyText }) {
      await loginAs(page, baseUrl, DEMO_ORG.email, DEMO_ORG.password)
      await page.goto(`${baseUrl}#/admin`)
      await waitFor(async () => (await bodyText(page)).includes('Admin sign in'), { label: 'org sees admin login, not the panel' })
      if ((await bodyText(page)).includes('Admin panel')) throw new Error('org account reached the admin panel')
    },
  },
];
