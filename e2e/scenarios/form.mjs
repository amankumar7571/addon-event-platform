// Form scenarios — split out of e2e/scenarios.mjs; code unchanged.
import { PNG_PATH, createEvent, getPublicEvent, loginAs, openRegistrationForm, publishEvent, registerOrg, uniqueEmail, updateEvent } from './shared.mjs'

export const formScenarios = [
  {
    id: 'f1',
    name: 'Form builder: all 10 field types render on the public page',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'Fields Org', email: uniqueEmail('fields'), password: 'Test@1234' })
      const ev = await createEvent(org.token, { name: 'Fields Fest' })
      const fields = [
        { key: 'name', label: 'Full Name', type: 'short_text', required: true, order: 0 },
        { key: 'email', label: 'Email', type: 'email', required: true, order: 1 },
        { key: 'phone', label: 'Phone', type: 'phone', required: true, order: 2 },
        { key: 'bio', label: 'Short Bio', type: 'long_text', required: false, order: 3 },
        { key: 'age', label: 'Age', type: 'number', required: false, order: 4, validation: { min: 10, max: 99 } },
        { key: 'track', label: 'Track', type: 'dropdown', required: false, order: 5, options: ['AI', 'Web', 'Data'] },
        { key: 'mode', label: 'Attendance', type: 'radio', required: false, order: 6, options: ['In person', 'Online'] },
        { key: 'interests', label: 'Interests', type: 'checkbox', required: false, order: 7, options: ['Talks', 'Workshops'] },
        { key: 'dob', label: 'Date of Birth', type: 'date', required: false, order: 8 },
        { key: 'idproof', label: 'ID Proof', type: 'file', required: false, order: 9, validation: { allowedFileTypes: '.png, .jpg', maxFileSizeMB: 5 } },
      ]
      await updateEvent(org.token, ev._id, { formFields: fields })
      await publishEvent(org.token, ev._id)
      await openRegistrationForm(page, baseUrl, ev.slug, 'General')
      for (const label of ['Full Name', 'Email', 'Phone', 'Short Bio', 'Age', 'Track', 'Attendance', 'Interests', 'Date of Birth', 'ID Proof']) {
        if (label === 'Interests') {
          // Checkbox groups render as a text heading + option checkboxes,
          // not a labelled control, so check the heading and an option.
          await waitFor(async () => (await bodyText(page)).includes('Interests'), { label: 'field "Interests" renders' })
          await waitFor(async () => (await page.getByLabel('Talks').count()) > 0, { label: 'Interests options render' })
        } else {
          await waitFor(async () => (await page.getByLabel(label).count()) > 0, { label: `field "${label}" renders` })
        }
      }
    },
  },
  {
    id: 'f2',
    name: 'Form builder: add a custom field and remove it again',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'AddField Org', email: uniqueEmail('addfield'), password: 'Test@1234' })
      const ev = await createEvent(org.token, { name: 'AddField Fest' })
      await loginAs(page, baseUrl, org.org.email, 'Test@1234')
      await page.goto(`${baseUrl}#/events/${ev._id}/edit`)
      await page.getByRole('tab', { name: 'Form' }).click()
      await page.getByRole('button', { name: '+ Add form field' }).click()
      // Builder labels are siblings of their inputs (not associated), so
      // scope by the field card + field block instead of getByLabel.
      const newCard = page.locator('.field-card').last()
      await newCard.locator('.field', { hasText: 'Label' }).locator('input').fill('T-shirt size')
      const typeSelect = newCard.locator('.field', { hasText: 'Type' }).locator('select')
      await typeSelect.selectOption('dropdown')
      await newCard.locator('.field', { hasText: 'Options (one per line)' }).locator('textarea').fill('S\nM\nL')
      await page.getByRole('button', { name: 'Save form' }).click()
      await waitFor(async () => (await bodyText(page)).includes('Form saved'), { label: 'field saved' })
      // It renders on the public page once published.
      await publishEvent(org.token, ev._id)
      await openRegistrationForm(page, baseUrl, ev.slug, 'General')
      await waitFor(async () => (await page.getByLabel('T-shirt size').count()) > 0, { label: 'custom field on public form' })
      const opts = await page.getByLabel('T-shirt size').locator('option').allInnerTexts()
      if (!opts.join(',').includes('S') || !opts.join(',').includes('L')) throw new Error(`dropdown options missing: ${opts.join(',')}`)
      // Remove it again via the builder.
      await page.goto(`${baseUrl}#/events/${ev._id}/edit`)
      await page.getByRole('tab', { name: 'Form' }).click()
      const card = page.locator('.field-card').filter({ has: page.locator('input[value="T-shirt size"]') })
      await card.locator('button[aria-label="Remove field"]').click()
      await page.getByRole('button', { name: 'Save form' }).click()
      await waitFor(async () => (await bodyText(page)).includes('Form saved'), { label: 'removal saved' })
      const fresh = await getPublicEvent(ev.slug)
      if (fresh.event.formFields.some((f) => f.label === 'T-shirt size')) throw new Error('field still present after removal')
    },
  },
  {
    id: 'f3',
    name: 'Form builder: required toggle blocks empty submit',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'Req Org', email: uniqueEmail('req'), password: 'Test@1234' })
      const ev = await createEvent(org.token, { name: 'Req Fest' })
      await loginAs(page, baseUrl, org.org.email, 'Test@1234')
      await page.goto(`${baseUrl}#/events/${ev._id}/edit`)
      await page.getByRole('tab', { name: 'Form' }).click()
      // Make "College / University" required (the field card whose label input holds that value).
      const college = page.locator('.field-card').filter({ has: page.locator('input[value="College / University"]') }).first()
      await college.locator('.check-line input[type="checkbox"]').click()
      await page.getByRole('button', { name: 'Save form' }).click()
      await waitFor(async () => (await bodyText(page)).includes('Form saved'), { label: 'required saved' })
      await publishEvent(org.token, ev._id)
      await openRegistrationForm(page, baseUrl, ev.slug, 'General')
      await page.getByLabel('Full Name').fill('Req Tester')
      await page.getByLabel('Email').fill(uniqueEmail('reqt'))
      await page.getByLabel('Phone').fill('+91 98765 00004')
      await page.getByRole('button', { name: /Confirm registration/ }).click()
      await waitFor(async () => (await bodyText(page)).includes('College / University is required'), { label: 'required error shown' })
    },
  },
  {
    id: 'f4',
    name: 'Public form: bad email and bad phone show validation errors',
    async run(page, baseUrl, { waitFor, bodyText }) {
      await openRegistrationForm(page, baseUrl, 'techfest-2027', 'General')
      await page.getByLabel('Full Name').fill('Valid Tester')
      await page.getByLabel('Email').fill('not-an-email')
      await page.getByLabel('Phone').fill('123')
      await page.getByRole('button', { name: /Confirm registration/ }).click()
      await waitFor(async () => (await bodyText(page)).includes('must be a valid email address'), { label: 'email error' })
      await waitFor(async () => (await bodyText(page)).includes('must be a valid phone number'), { label: 'phone error' })
    },
  },
  {
    id: 'f5',
    name: 'Form builder: dropdown options set in builder appear on public form',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'Opts Org', email: uniqueEmail('opts'), password: 'Test@1234' })
      const ev = await createEvent(org.token, { name: 'Opts Fest' })
      await loginAs(page, baseUrl, org.org.email, 'Test@1234')
      await page.goto(`${baseUrl}#/events/${ev._id}/edit`)
      await page.getByRole('tab', { name: 'Form' }).click()
      await page.getByRole('button', { name: '+ Add form field' }).click()
      const newCard = page.locator('.field-card').last()
      await newCard.locator('.field', { hasText: 'Label' }).locator('input').fill('Meal preference')
      await newCard.locator('.field', { hasText: 'Type' }).locator('select').selectOption('dropdown')
      await newCard.locator('.field', { hasText: 'Options (one per line)' }).locator('textarea').fill('Veg\nNon-veg\nVegan')
      await page.getByRole('button', { name: 'Save form' }).click()
      await waitFor(async () => (await bodyText(page)).includes('Form saved'), { label: 'options saved' })
      await publishEvent(org.token, ev._id)
      await openRegistrationForm(page, baseUrl, ev.slug, 'General')
      const opts = await page.getByLabel('Meal preference').locator('option').allInnerTexts()
      if (!opts.includes('Vegan')) throw new Error(`Vegan option missing: ${opts.join(',')}`)
    },
  },
  {
    id: 'f6',
    name: 'Public form: file upload field accepts an image and registers',
    async run(page, baseUrl, { waitFor, bodyText }) {
      const org = await registerOrg({ name: 'File Org', email: uniqueEmail('file'), password: 'Test@1234' })
      const ev = await createEvent(org.token, { name: 'File Fest' })
      const fields = [
        { key: 'name', label: 'Full Name', type: 'short_text', required: true, order: 0 },
        { key: 'email', label: 'Email', type: 'email', required: true, order: 1 },
        { key: 'phone', label: 'Phone', type: 'phone', required: true, order: 2 },
        { key: 'idproof', label: 'ID Proof', type: 'file', required: true, order: 3, validation: { allowedFileTypes: '.png, .jpg', maxFileSizeMB: 5 } },
      ]
      await updateEvent(org.token, ev._id, { formFields: fields })
      await publishEvent(org.token, ev._id)
      await openRegistrationForm(page, baseUrl, ev.slug, 'General')
      await page.getByLabel('Full Name').fill('File Tester')
      await page.getByLabel('Email').fill(uniqueEmail('filet'))
      await page.getByLabel('Phone').fill('+91 98765 00005')
      await page.locator('#ff-idproof').setInputFiles(PNG_PATH)
      await waitFor(async () => (await bodyText(page)).includes('Uploaded:'), { label: 'file uploaded' })
      await page.getByRole('button', { name: /Confirm registration/ }).click()
      await waitFor(async () => (await bodyText(page)).includes("registered!"), { label: 'registration with file succeeded' })
    },
  },
];
