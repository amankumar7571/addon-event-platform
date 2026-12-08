import { chromium } from 'playwright-core';
import fs from 'node:fs';

const WEB = 'http://localhost:5173';
const OUT = '/home/hatch/workspace/addon-event-platform/shots';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));

async function shot(name, url, waitMs = 1500) {
  await page.goto(url, { waitUntil: 'networkidle' }).catch(() => {});
  await page.waitForTimeout(waitMs);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log('shot', name);
}

await shot('01-home', `${WEB}/#/`);
await shot('02-public-event', `${WEB}/#/event/techfest-2027`, 2000);

// Log in as the demo org through the UI, then capture the logged-in screens.
await page.goto(`${WEB}/#/login`, { waitUntil: 'networkidle' });
await page.waitForTimeout(800);
await page.fill('input[type="email"]', 'test@evently.demo');
await page.fill('input[type="password"]', 'Test@1234');
await page.click('button[type="submit"]');
await page.waitForTimeout(1500);
await page.screenshot({ path: `${OUT}/03-dashboard.png` });
console.log('shot 03-dashboard');

const id = '6b1812c6619131dd2e8e656c';
await shot('04-builder', `${WEB}/#/events/${id}/edit`, 2000);
await shot('05-manage', `${WEB}/#/events/${id}/manage`, 2000);
await browser.close();
console.log('done');
