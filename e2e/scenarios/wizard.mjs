// Wizard scenarios — split out of e2e/scenarios.mjs; code unchanged.
import { futureDate, loginAs, registerOrg, uniqueEmail } from './shared.mjs'

export const wizardScenarios = [
  {
    id: 'w1',
    name: 'Wizard: 5 steps, draft autosave, reload keeps progress, publish works',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'Wizard Org', email: uniqueEmail('wiz'), password: 'Test@1234' })
      await loginAs(page, baseUrl, org.org.email, 'Test@1234')
      await page.goto(`${baseUrl}#/events/new`)
      // Step 1 — basics
      await page.locator('#w-name').fill('Wizard Fest')
      await page.locator('#w-desc').fill('Built end to end in the browser test.')
      await page.locator('#w-date').fill(futureDate(25))
      await page.getByRole('button', { name: 'Create draft & continue' }).click()
      await waitFor(async () => page.url().includes('#/events/new/'), { label: 'draft id in URL after step 1' })
      await waitFor(async () => (await bodyText(page)).includes('When & where'), { label: 'step 2 shown' })
      // Reload mid-wizard: draft must be restored.
      await page.reload()
      await waitFor(async () => (await page.locator('#w-name').inputValue()) === 'Wizard Fest', { label: 'draft restored after reload' })
      await page.getByRole('button', { name: /Save & continue/ }).click()
      await waitFor(async () => (await bodyText(page)).includes('When & where'), { label: 'step 2 after reload' })
      // Step 2 — date & venue
      await page.locator('#w-date2').fill(futureDate(25))
      await page.locator('#w-start').fill('10:00')
      await page.locator('#w-end').fill('17:00')
      await page.locator('#w-venue').fill('Main Hall, Ghaziabad')
      await page.getByRole('button', { name: /Save & continue/ }).click()
      await waitFor(async () => (await bodyText(page)).includes('Tickets'), { label: 'step 3 shown' })
      // Step 3 — add a 1-seat VIP category.
      await page.getByRole('button', { name: '+ Add ticket category' }).click()
      const lastTicket = page.locator('.ticket-row').last()
      await lastTicket.locator('.field', { hasText: 'Category name' }).locator('input').fill('VIP')
      await lastTicket.locator('.field', { hasText: 'Total seats' }).locator('input').fill('1')
      await page.getByRole('button', { name: /Save & continue/ }).click()
      await waitFor(async () => (await bodyText(page)).includes('Registration form'), { label: 'step 4 shown' })
      // Step 4 — keep default fields
      await page.getByRole('button', { name: /Save & continue/ }).click()
      await waitFor(async () => (await bodyText(page)).includes('Review'), { label: 'step 5 review shown' })
      await waitFor(async () => (await bodyText(page)).includes('VIP (1 seats)'), { label: 'review lists VIP ticket' })
      // Step 5 — preview renders the draft page, then publish
      await waitFor(async () => (await bodyText(page)).includes('Live preview'), { label: 'live preview shown' })
      await page.getByRole('button', { name: 'Publish event' }).click()
      await page.waitForURL(/manage/)
      await waitFor(async () => (await bodyText(page)).includes('Wizard Fest'), { label: 'manage page after publish' })
      // Public page live with the VIP ticket (1 seat = low stock state).
      await page.goto(`${baseUrl}#/event/wizard-fest`)
      await waitFor(async () => (await bodyText(page)).includes('VIP'), { label: 'VIP ticket on public page' })
      await waitFor(async () => (await bodyText(page)).includes('Only 1 left!'), { label: 'VIP shows low-stock state' })
    },
  },
];
