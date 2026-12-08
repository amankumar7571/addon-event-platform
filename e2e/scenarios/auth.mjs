// Auth scenarios — split out of e2e/scenarios.mjs; code unchanged.
import { DEMO_ORG, PNG_PATH, createEvent, loginAs, registerOrg, uniqueEmail } from './shared.mjs'

export const authScenarios = [
  {
    id: 'a1',
    name: 'Org signup with logo upload lands on dashboard',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const email = uniqueEmail('signup')
      await page.goto(`${baseUrl}#/signup`)
      await page.locator('#su-name').fill('E2E Events Co')
      await page.locator('#su-email').fill(email)
      await page.locator('#su-phone').fill('+91 98765 11111')
      await page.locator('#su-pass').fill('Test@1234')
      await page.locator('#su-confirm').fill('Test@1234')
      await page.locator('#su-logo').setInputFiles(PNG_PATH)
      await waitFor(async () => (await bodyText(page)).includes('e2e-test.png'), { label: 'logo preview shown' })
      await page.getByRole('button', { name: 'Create account' }).click()
      await page.waitForURL(/dashboard/)
      await waitFor(async () => (await bodyText(page)).includes('Hello, E2E Events Co'), { label: 'dashboard greets new org' })
    },
  },
  {
    id: 'a2',
    name: 'Signup validation: bad email, short password, duplicate email',
    async run(page, baseUrl, { waitFor, bodyText }) {
      await page.goto(`${baseUrl}#/signup`)
      const fill = async (email, pass) => {
        await page.locator('#su-name').fill('E2E Events Co')
        await page.locator('#su-email').fill(email)
        await page.locator('#su-phone').fill('+91 98765 11111')
        await page.locator('#su-pass').fill(pass)
        await page.locator('#su-confirm').fill(pass)
        await page.getByRole('button', { name: 'Create account' }).click()
      }
      await fill('not-an-email', 'Test@1234')
      // The email input is type="email", so the browser's native
      // validation blocks the submit before the app's own error can show
      // (the bubble is not in the DOM). Assert the native block instead:
      // still on signup, and the input reports itself invalid.
      await waitFor(async () => !(await page.locator('#su-email').evaluate((el) => el.validity.valid)), { label: 'bad email blocked by browser validation' })
      await waitFor(async () => page.url().includes('#/signup'), { label: 'still on signup after bad email' })
      await fill(uniqueEmail('v'), 'short')
      await waitFor(async () => (await bodyText(page)).includes('at least 8 characters'), { label: 'short password error' })
      await fill(DEMO_ORG.email, 'Test@1234')
      await waitFor(async () => (await bodyText(page)).includes('already exists'), { label: 'duplicate email error' })
    },
  },
  {
    id: 'a3',
    name: 'Login: wrong password rejected, correct password works',
    async run(page, baseUrl, { waitFor, bodyText }) {
      await page.goto(`${baseUrl}#/login`)
      await page.locator('#login-email').fill(DEMO_ORG.email)
      await page.locator('#login-password').fill('Wrong@1234')
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      await waitFor(async () => (await bodyText(page)).includes('Incorrect password'), { label: 'wrong password error' })
      await page.locator('#login-password').fill(DEMO_ORG.password)
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      await page.waitForURL(/dashboard/)
      await waitFor(async () => (await bodyText(page)).includes('Hello, Demo Events Org'), { label: 'dashboard after login' })
    },
  },
  {
    id: 'a4',
    name: 'Logout returns to signed-out state',
    async run(page, baseUrl, { waitFor, bodyText }) {
      await loginAs(page, baseUrl, DEMO_ORG.email, DEMO_ORG.password)
      await page.getByRole('button', { name: 'Sign out' }).click()
      await waitFor(async () => (await bodyText(page)).includes('Organiser sign in'), { label: 'sign-in link visible after logout' })
      await page.goto(`${baseUrl}#/dashboard`)
      await waitFor(async () => (await bodyText(page)).includes('Welcome back'), { label: 'dashboard redirects to login' })
    },
  },
  {
    id: 'a5',
    name: 'Protected routes redirect to login when logged out',
    async run(page, baseUrl, { waitFor, bodyText }) {
      await page.goto(`${baseUrl}#/dashboard`)
      await waitFor(async () => (await bodyText(page)).includes('Welcome back'), { label: 'login page shown' })
      await page.goto(`${baseUrl}#/events/new`)
      await waitFor(async () => (await bodyText(page)).includes('Welcome back'), { label: 'wizard redirects to login' })
      await page.goto(`${baseUrl}#/admin`)
      await waitFor(async () => (await bodyText(page)).includes('Admin sign in'), { label: 'admin redirects to admin login' })
    },
  },
  {
    id: 'a6',
    name: 'Cross-org isolation: org B cannot open org A event (UI)',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const a = await registerOrg({ name: 'Org A', email: uniqueEmail('orga'), password: 'Test@1234' })
      const ev = await createEvent(a.token, { name: 'Org A Secret Event' })
      const b = await registerOrg({ name: 'Org B', email: uniqueEmail('orgb'), password: 'Test@1234' })
      await loginAs(page, baseUrl, b.org.email, 'Test@1234')
      await page.goto(`${baseUrl}#/events/${ev._id}/edit`)
      await waitFor(async () => (await bodyText(page)).includes('Event not found'), { label: 'edit page 404s for other org' })
      await page.goto(`${baseUrl}#/events/${ev._id}/manage`)
      await waitFor(async () => (await bodyText(page)).includes('Event not found'), { label: 'manage page 404s for other org' })
    },
  },
];
