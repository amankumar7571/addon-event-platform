// API-level helpers for the e2e scenarios (setup via the real API, then
// verify through the browser UI). All data is created against the
// in-memory dev database the runner starts, so every run starts clean.

export function apiBase() {
  return process.env.E2E_API_URL || 'http://127.0.0.1:5000/api'
}

let counter = 0
export function uniqueEmail(prefix = 'e2e') {
  counter += 1
  return `${prefix}-${Date.now()}-${counter}@test.demo`
}

async function api(path, { method = 'GET', token = null, body = null } = {}) {
  const res = await fetch(`${apiBase()}${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status}: ${data.error || JSON.stringify(data).slice(0, 200)}`)
  return data
}

export async function registerOrg({ name, email, password, phone = '+91 98765 00000' }) {
  const data = await api('/auth/register', { method: 'POST', body: { name, email, phone, password } })
  return { token: data.token, org: data.org }
}

export async function loginOrg(email, password) {
  const data = await api('/auth/login', { method: 'POST', body: { email, password } })
  return { token: data.token, org: data.org }
}

export async function createEvent(token, fields) {
  const date = new Date()
  date.setDate(date.getDate() + 30)
  const data = await api('/org/events', {
    method: 'POST',
    token,
    body: { name: `E2E Event ${Date.now()}`, date: date.toISOString().slice(0, 10), ...fields },
  })
  return data.event
}

export async function updateEvent(token, id, patch) {
  const data = await api(`/org/events/${id}`, { method: 'PUT', token, body: patch })
  return data.event
}

export async function publishEvent(token, id) {
  const data = await api(`/org/events/${id}/publish`, { method: 'POST', token })
  return data.event
}

export async function getPublicEvent(slug) {
  return api(`/public/events/${slug}`)
}

export async function registerVisitor(slug, { ticketCategoryId, ticketCategory, quantity = 1, values }) {
  return api(`/public/events/${slug}/register`, {
    method: 'POST',
    body: { ticketCategoryId, ticketCategory, quantity, values },
  })
}
