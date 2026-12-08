// Responsive scenarios — split out of e2e/scenarios.mjs; code unchanged.
import { DEMO_ORG, loginAs } from './shared.mjs'

export const responsiveScenarios = [
  {
    id: 'r1',
    name: 'Mobile 390px: home and public page usable, no horizontal overflow',
    viewport: { width: 390, height: 844 },
    async run(page, baseUrl, { waitFor, bodyText }) {
      await page.goto(baseUrl)
      await waitFor(async () => (await bodyText(page)).includes('TechFest 2027'), { label: 'home loads on mobile' })
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      if (overflow > 0) throw new Error(`horizontal overflow on mobile home: ${overflow}px`)
      await page.goto(`${baseUrl}#/event/techfest-2027`)
      await waitFor(async () => (await bodyText(page)).includes('Tickets'), { label: 'public page loads on mobile' })
      const overflow2 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      if (overflow2 > 0) throw new Error(`horizontal overflow on mobile public page: ${overflow2}px`)
      await page.locator('.ticket-card', { hasText: 'General' }).first().click()
      await page.getByRole('button', { name: 'Register now' }).click()
      await waitFor(async () => (await bodyText(page)).includes('Register — General'), { label: 'registration form opens on mobile' })
    },
  },
  {
    id: 'r2',
    name: 'Tablet 768px: home and dashboard without overflow',
    viewport: { width: 768, height: 1024 },
    async run(page, baseUrl, { waitFor, bodyText }) {
      await page.goto(baseUrl)
      await waitFor(async () => (await bodyText(page)).includes('TechFest 2027'), { label: 'home loads on tablet' })
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      if (overflow > 0) throw new Error(`horizontal overflow on tablet home: ${overflow}px`)
      await loginAs(page, baseUrl, DEMO_ORG.email, DEMO_ORG.password)
      const overflow2 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      if (overflow2 > 0) throw new Error(`horizontal overflow on tablet dashboard: ${overflow2}px`)
    },
  },
];
