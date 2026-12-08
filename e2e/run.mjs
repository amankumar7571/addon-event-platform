// Headless end-to-end runner for Evently (Addon Shareware assignment).
// One command: `node run.mjs` (from ~/workspace/addon-event-platform/e2e).
//   1. Builds the production client (`npm run build` in client/, with
//      VITE_API_URL pointed at the local API — must pass).
//   2. Starts the API server on :5000 (in-memory Mongo, auto-seeded demo
//      org + TechFest 2027; auth rate limit raised so the run itself is
//      not blocked by its own logins).
//   3. Serves client/dist/ with `vite preview` on http://127.0.0.1:4173.
//   4. Drives the BUILT app in real headless Chromium (Playwright-managed
//      binary) through every scenario in scenarios.mjs, each in a FRESH
//      browser context (empty localStorage).
//   5. Captures console errors + failed requests per scenario and prints a
//      PASS/FAIL summary. Exits non-zero on any failure.
//
// Run a subset: `node run.mjs a1 d1 p2` (scenario ids).
// Everything runs against localhost; the only network use is the mailer's
// Ethereal attempt (best-effort, sandboxed when unreachable).

import { spawn, execSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { scenarios } from './scenarios.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
// Port 5001 (not 5000): a dev API server may already be running on :5000,
// and the runner must never test against a stale server by accident.
const API_PORT = 5001
const WEB_PORT = 4173
const API_URL = `http://127.0.0.1:${API_PORT}`
// Helpers read this lazily at call time (see e2e/helpers.mjs).
process.env.E2E_API_URL = `${API_URL}/api`
const WEB_URL = `http://127.0.0.1:${WEB_PORT}/`
const SCENARIO_TIMEOUT_MS = 180000

const only = process.argv.slice(2).filter((a) => !a.startsWith('-'))
const selected = only.length ? scenarios.filter((s) => only.includes(s.id)) : scenarios
if (only.length && selected.length !== only.length) {
  const known = scenarios.map((s) => s.id).join(', ')
  console.error(`Unknown scenario id in: ${only.join(' ')} (known: ${known})`)
  process.exit(2)
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export async function waitForServer(url, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    try {
      const res = await fetch(url)
      if (res.ok) return
    } catch { /* not up yet */ }
    if (Date.now() > deadline) throw new Error(`server did not answer at ${url}`)
    await sleep(200)
  }
}

// Wait until `fn` returns truthy (polls every 100ms).
export async function waitFor(fn, { timeout = 15000, label = 'condition' } = {}) {
  const deadline = Date.now() + timeout
  let lastError = null
  for (;;) {
    try {
      if (await fn()) return true
    } catch (e) {
      lastError = e
    }
    if (Date.now() > deadline) {
      throw new Error(`Timed out waiting for: ${label}${lastError ? ` (last error: ${lastError.message})` : ''}`)
    }
    await sleep(100)
  }
}

// Text content of the page body (for assertions on messages).
export async function bodyText(page) {
  return page.evaluate(() => document.body.innerText)
}

console.log('== Evently e2e ==')
console.log('[1/4] Building the client...')
execSync('npm run build', {
  cwd: path.join(ROOT, 'client'),
  stdio: 'inherit',
  env: { ...process.env, VITE_API_URL: `${API_URL}/api` },
})

// The in-memory Mongo writes ~300 MB of data files per server start into
// os.tmpdir() (/tmp is a 512 MB tmpfs here and fills up fast). Point the
// API server at a project-local temp dir that we wipe first — never touch
// /tmp, where a dev server's live database may live.
const E2E_TMP = path.join(ROOT, 'e2e', '.tmp')
execSync(`rm -rf ${E2E_TMP}`)
execSync(`mkdir -p ${E2E_TMP}`)

console.log('[2/4] Starting the API server on :5001 ...')
const api = spawn('node', ['src/index.js'], {
  cwd: path.join(ROOT, 'server'),
  // The preview origin (127.0.0.1:4173) must be in the API's CORS allowlist;
  // the server reads it from CLIENT_URL (default is the Vite dev origin).
  env: { ...process.env, AUTH_RATE_LIMIT_MAX: '1000', PORT: String(API_PORT), CLIENT_URL: WEB_URL.replace(/\/$/, ''), TMPDIR: E2E_TMP },
  stdio: 'pipe',
})
let apiLog = ''
// Stream the API log to disk as it happens so scenarios can assert on it
// (e.g. the sandbox confirmation-email record).
import { createWriteStream } from 'node:fs'
const apiLogStream = createWriteStream(path.join(ROOT, 'e2e', 'api-server.log'), { flags: 'w' })
api.stdout.on('data', (d) => { apiLog += d; apiLogStream.write(d) })
api.stderr.on('data', (d) => { apiLog += d; apiLogStream.write(d) })

console.log(`[3/4] Serving dist/ on ${WEB_URL} ...`)
const preview = spawn(
  'node',
  [path.join(ROOT, 'client', 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(WEB_PORT), '--strictPort', '--host', '127.0.0.1'],
  { cwd: path.join(ROOT, 'client'), stdio: 'pipe' },
)
let previewLog = ''
preview.stdout.on('data', (d) => { previewLog += d })
preview.stderr.on('data', (d) => { previewLog += d })

const results = []
let browser = null
try {
  await waitForServer(`${API_URL}/api/health`)
  await waitForServer(WEB_URL)
  console.log('[4/4] Launching headless Chromium...')
  browser = await chromium.launch({
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
  })

  for (const scenario of selected) {
    const context = await browser.newContext({ viewport: scenario.viewport || { width: 1280, height: 800 } })
    const page = await context.newPage()
    const consoleErrors = []
    const failedRequests = []
    // Expected 4xx responses from the API (wrong password, duplicate email,
    // sold out...) are handled by the UI and shown as messages — the browser
    // still logs them as "Failed to load resource", which is not an app bug.
    // Track the API 4xx statuses seen, and filter matching console lines.
    const api4xx = new Set()
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text())
    })
    page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err.message}`))
    page.on('requestfailed', (req) => failedRequests.push(`${req.method()} ${req.url()} (${req.failure()?.errorText || 'failed'})`))
    page.on('response', (res) => {
      if (res.url().includes('/api/') && res.status() >= 400 && res.status() < 500) api4xx.add(res.status())
      if (res.status() >= 400 && !res.url().includes('/api/')) {
        failedRequests.push(`${res.status()} ${res.url()}`)
      }
    })
    const started = Date.now()
    try {
      await Promise.race([
        scenario.run(page, WEB_URL, { waitFor, bodyText, sleep }),
        new Promise((_, reject) => setTimeout(() => reject(new Error(`scenario timeout after ${SCENARIO_TIMEOUT_MS}ms`)), SCENARIO_TIMEOUT_MS)),
      ])
      // Console errors / failed API calls fail the scenario too (Aman's rule:
      // no errors, nothing disconnected) — except the expected 4xx API
      // responses tracked above.
      const realConsoleErrors = consoleErrors.filter((text) => {
        const m = text.match(/Failed to load resource: the server responded with a status of (\d+)/)
        return !(m && api4xx.has(Number(m[1])))
      })
      if (realConsoleErrors.length) throw new Error(`console errors: ${realConsoleErrors.slice(0, 3).join(' | ')}`)
      if (failedRequests.length) throw new Error(`failed requests: ${failedRequests.slice(0, 3).join(' | ')}`)
      results.push({ id: scenario.id, name: scenario.name, ok: true, ms: Date.now() - started })
      console.log(`PASS ${scenario.id} ${scenario.name} (${Date.now() - started}ms)`)
    } catch (e) {
      results.push({ id: scenario.id, name: scenario.name, ok: false, error: e.message, ms: Date.now() - started })
      console.log(`FAIL ${scenario.id} ${scenario.name}: ${e.message}`)
      if (consoleErrors.length) console.log(`     console: ${consoleErrors.slice(0, 5).join(' | ')}`)
      if (failedRequests.length) console.log(`     requests: ${failedRequests.slice(0, 5).join(' | ')}`)
      try {
        await page.screenshot({ path: path.join(ROOT, 'e2e', `fail-${scenario.id}.png`) })
        console.log(`     screenshot: e2e/fail-${scenario.id}.png`)
      } catch { /* ignore */ }
    } finally {
      await context.close()
    }
  }
} finally {
  if (browser) await browser.close()
  preview.kill()
  api.kill()
  apiLogStream.end()
  // The in-memory Mongo leaves data dirs under /tmp; the API server's
  // shutdown is abrupt, so stale dirs pile up (512 MB tmpfs). The runner
  // does not delete them while a server might still run elsewhere.
}

const failed = results.filter((r) => !r.ok)
console.log(`\n== Summary: ${results.length - failed.length}/${results.length} passed ==`)
for (const r of results.filter((x) => !x.ok)) console.log(`  FAIL ${r.id}: ${r.error}`)
if (apiLog.includes('[mail sandbox]') || apiLog.includes('[mail] Ethereal')) {
  console.log('  (note: confirmation email reached the sandbox mailer)')
}
process.exit(failed.length ? 1 : 0)
