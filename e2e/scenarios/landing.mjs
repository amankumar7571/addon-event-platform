// Landing scenarios — split out of e2e/scenarios.mjs; code unchanged.
import { PNG_PATH, createEvent, loginAs, registerOrg, uniqueEmail } from './shared.mjs'

export const landingScenarios = [
  {
    id: 'l1',
    name: 'Landing builder: all 3 templates render distinctly in preview',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'Template Org', email: uniqueEmail('tpl'), password: 'Test@1234' })
      const ev = await createEvent(org.token, { name: 'Template Fest' })
      await loginAs(page, baseUrl, org.org.email, 'Test@1234')
      await page.goto(`${baseUrl}#/events/${ev._id}/edit`)
      await page.getByRole('tab', { name: 'Landing page' }).click()
      await page.getByRole('button', { name: 'Show preview' }).click()
      for (const tpl of ['Classic', 'Modern', 'Minimal']) {
        // Template buttons carry name + description in their accessible
        // name ("Classic Centred hero, ..."), so no exact match.
        await page.getByRole('button', { name: tpl }).click()
        await page.getByRole('button', { name: 'Save theme' }).click()
        await waitFor(async () => (await bodyText(page)).includes('Theme saved'), { label: `${tpl} theme saved` })
        const cls = await page.locator('.preview-frame .pub').getAttribute('class')
        if (!cls.includes(`tpl-${tpl.toLowerCase()}`)) throw new Error(`preview did not switch to ${tpl} (class: ${cls})`)
      }
    },
  },
  {
    id: 'l2',
    name: 'Landing builder: add a section, it appears and saves',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'AddSec Org', email: uniqueEmail('addsec'), password: 'Test@1234' })
      const ev = await createEvent(org.token, { name: 'AddSec Fest' })
      await loginAs(page, baseUrl, org.org.email, 'Test@1234')
      await page.goto(`${baseUrl}#/events/${ev._id}/edit`)
      await page.getByRole('tab', { name: 'Landing page' }).click()
      const before = await page.locator('.section-item').count()
      await page.getByRole('button', { name: '+ Custom' }).click()
      await waitFor(async () => (await page.locator('.section-item').count()) === before + 1, { label: 'section added' })
      await page.getByRole('button', { name: 'Save sections' }).click()
      await waitFor(async () => (await bodyText(page)).includes('Sections saved'), { label: 'sections saved' })
    },
  },
  {
    id: 'l3',
    name: 'Landing builder: remove a section',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'RmSec Org', email: uniqueEmail('rmsec'), password: 'Test@1234' })
      const ev = await createEvent(org.token, { name: 'RmSec Fest' })
      await loginAs(page, baseUrl, org.org.email, 'Test@1234')
      await page.goto(`${baseUrl}#/events/${ev._id}/edit`)
      await page.getByRole('tab', { name: 'Landing page' }).click()
      const before = await page.locator('.section-item').count()
      await page.getByLabel('Remove section').first().click()
      await waitFor(async () => (await page.locator('.section-item').count()) === before - 1, { label: 'section removed' })
      await page.getByRole('button', { name: 'Save sections' }).click()
      await waitFor(async () => (await bodyText(page)).includes('Sections saved'), { label: 'removal saved' })
    },
  },
  {
    id: 'l4',
    name: 'Landing builder: reorder with up/down buttons and drag-and-drop',
    // Tall viewport: the Schedule card is ~650px tall, so both drag
    // handles must fit on screen at once — the mouse cannot drag to a
    // point outside the viewport.
    viewport: { width: 1280, height: 1600 },
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'Reord Org', email: uniqueEmail('reord'), password: 'Test@1234' })
      const ev = await createEvent(org.token, { name: 'Reord Fest' })
      await loginAs(page, baseUrl, org.org.email, 'Test@1234')
      await page.goto(`${baseUrl}#/events/${ev._id}/edit`)
      await page.getByRole('tab', { name: 'Landing page' }).click()
      const firstTitle = () => page.locator('.sec-title').first().innerText()
      if ((await firstTitle()) !== 'About the Event') throw new Error(`expected first section About the Event, got ${await firstTitle()}`)
      // Up/down: move About below Schedule.
      await page.getByLabel('Move section down').first().click()
      await waitFor(async () => (await firstTitle()) === 'Event Schedule', { label: 'down button reordered sections' })
      // Drag-and-drop: drag the (now first) Schedule section below the next one.
      // Drag from the handle, not the card centre — the centre sits over a
      // text input/textarea, and browsers never start a drag from there.
      // Scroll explicitly so the first handle sits ~150px from the top: the
      // two handles are ~1250px apart, so a 1600px viewport then holds both.
      // (scrollIntoViewIfNeeded alone overshoots and pushes the source out
      // of view again.) Then drive the mouse by hand — locator.dragTo does
      // its own scrolling and loses the target here.
      const source = page.locator('.section-item').first().locator('.drag-handle')
      const target = page.locator('.section-item').nth(1).locator('.drag-handle')
      await page.evaluate(() => {
        const el = document.querySelector('.section-item .drag-handle')
        const y = el.getBoundingClientRect().top + window.scrollY
        window.scrollTo({ top: Math.max(0, y - 150), behavior: 'instant' })
      })
      const srcBox = await source.boundingBox()
      const dstBox = await target.boundingBox()
      await page.mouse.move(srcBox.x + srcBox.width / 2, srcBox.y + srcBox.height / 2)
      await page.mouse.down()
      await page.waitForTimeout(200)
      for (let i = 1; i <= 10; i++) {
        await page.mouse.move(srcBox.x + ((dstBox.x - srcBox.x) * i) / 10, srcBox.y + ((dstBox.y - srcBox.y) * i) / 10)
        await page.waitForTimeout(60)
      }
      await page.mouse.up()
      await waitFor(async () => (await firstTitle()) !== 'Event Schedule', { label: 'drag-and-drop reordered sections' })
      await page.getByRole('button', { name: 'Save sections' }).click()
      await waitFor(async () => (await bodyText(page)).includes('Sections saved'), { label: 'reorder saved' })
    },
  },
  {
    id: 'l5',
    name: 'Landing builder: hide a section, it disappears from preview',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'Hide Org', email: uniqueEmail('hide'), password: 'Test@1234' })
      const ev = await createEvent(org.token, { name: 'Hide Fest' })
      await loginAs(page, baseUrl, org.org.email, 'Test@1234')
      await page.goto(`${baseUrl}#/events/${ev._id}/edit`)
      await page.getByRole('tab', { name: 'Landing page' }).click()
      await page.getByRole('button', { name: 'Show preview' }).click()
      await waitFor(async () => (await bodyText(page)).includes('About the Event'), { label: 'About visible in preview' })
      // Hide the About section (first section's toggle — the checkbox
      // itself is visually hidden by the switch styling, so click its label).
      await page.locator('.section-item').first().locator('.toggle').click()
      await page.getByRole('button', { name: 'Save sections' }).click()
      await waitFor(async () => (await bodyText(page)).includes('Sections saved'), { label: 'hide saved' })
      const previewText = await page.locator('.preview-frame').innerText()
      if (previewText.includes('About the Event')) throw new Error('hidden section still shows in preview')
    },
  },
  {
    id: 'l6',
    name: 'Landing builder: edit section title and body, preview updates',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'EditSec Org', email: uniqueEmail('editsec'), password: 'Test@1234' })
      const ev = await createEvent(org.token, { name: 'EditSec Fest' })
      await loginAs(page, baseUrl, org.org.email, 'Test@1234')
      await page.goto(`${baseUrl}#/events/${ev._id}/edit`)
      await page.getByRole('tab', { name: 'Landing page' }).click()
      const first = page.locator('.section-item').first()
      // First text input in the section card is its Title (item inputs
      // only exist once items are added).
      await first.locator('input[type="text"]').nth(0).fill('About the Fest')
      await first.locator('textarea').first().fill('This is the edited about text, written in the builder.')
      await page.getByRole('button', { name: 'Save sections' }).click()
      await waitFor(async () => (await bodyText(page)).includes('Sections saved'), { label: 'edit saved' })
      await page.getByRole('button', { name: 'Show preview' }).click()
      await waitFor(async () => (await bodyText(page)).includes('About the Fest'), { label: 'edited title in preview' })
      await waitFor(async () => (await bodyText(page)).includes('edited about text'), { label: 'edited body in preview' })
    },
  },
  {
    id: 'l7',
    name: 'Landing builder: theme colour change applies to preview',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'Theme Org', email: uniqueEmail('theme'), password: 'Test@1234' })
      const ev = await createEvent(org.token, { name: 'Theme Fest' })
      await loginAs(page, baseUrl, org.org.email, 'Test@1234')
      await page.goto(`${baseUrl}#/events/${ev._id}/edit`)
      await page.getByRole('tab', { name: 'Landing page' }).click()
      await page.locator('input[type="color"]').first().fill('#123456')
      await page.getByRole('button', { name: 'Save theme' }).click()
      await waitFor(async () => (await bodyText(page)).includes('Theme saved'), { label: 'theme saved' })
      await page.getByRole('button', { name: 'Show preview' }).click()
      const style = await page.locator('.preview-frame .pub').getAttribute('style')
      if (!style || !style.includes('#123456')) throw new Error(`preview style missing new primary colour: ${style}`)
    },
  },
  {
    id: 'l8',
    name: 'Landing builder: banner file upload and paste-URL both stick',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'Banner Org', email: uniqueEmail('banner'), password: 'Test@1234' })
      const ev = await createEvent(org.token, { name: 'Banner Fest' })
      await loginAs(page, baseUrl, org.org.email, 'Test@1234')
      await page.goto(`${baseUrl}#/events/${ev._id}/edit`)
      await page.getByRole('tab', { name: 'Landing page' }).click()
      await page.locator('input[type="file"]').first().setInputFiles(PNG_PATH)
      await waitFor(async () => (await bodyText(page)).includes('Banner uploaded'), { label: 'banner file uploaded' })
      await page.locator('#banner-url').fill('https://example.com/banner2.jpg')
      await page.getByRole('button', { name: 'Use URL' }).first().click()
      await waitFor(async () => (await bodyText(page)).includes('Banner URL saved'), { label: 'banner URL saved' })
      const src = await page.locator('img[alt="Current banner"]').getAttribute('src')
      if (!src || !src.includes('banner2.jpg')) throw new Error(`banner img did not switch to pasted URL: ${src}`)
    },
  },
  {
    id: 'l9',
    name: 'Landing builder: preview toggles desktop and mobile widths',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'Prev Org', email: uniqueEmail('prev'), password: 'Test@1234' })
      const ev = await createEvent(org.token, { name: 'Prev Fest' })
      await loginAs(page, baseUrl, org.org.email, 'Test@1234')
      await page.goto(`${baseUrl}#/events/${ev._id}/edit`)
      await page.getByRole('tab', { name: 'Landing page' }).click()
      await page.getByRole('button', { name: 'Show preview' }).click()
      await waitFor(async () => (await bodyText(page)).includes('Preview —'), { label: 'preview banner shown' })
      await page.getByRole('button', { name: 'Mobile (390px)' }).click()
      const mobileCls = await page.locator('.preview-frame').getAttribute('class')
      if (!mobileCls.includes('mobile')) throw new Error(`preview frame did not switch to mobile: ${mobileCls}`)
      await page.getByRole('button', { name: 'Desktop' }).click()
      const deskCls = await page.locator('.preview-frame').getAttribute('class')
      if (deskCls.includes('mobile')) throw new Error('preview frame stuck in mobile width')
    },
  },
];
