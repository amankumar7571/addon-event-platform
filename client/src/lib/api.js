// Evently API client — single place for all backend calls.
// Base URL: VITE_API_URL wins, else localhost:5000 in dev, else /api in prod.
// Upload paths like /uploads/x.jpg are relative to the API origin.
export const API_BASE =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? 'http://localhost:5000/api' : '/api');

export const API_ORIGIN = API_BASE.replace(/\/api\/?$/, '');

// Resolve a stored image path ("/uploads/x.jpg" or full URL) to a usable src.
export function imgUrl(path) {
  if (!path) return '';
  if (/^https?:\/\//i.test(path) || path.startsWith('data:')) return path;
  return API_ORIGIN + (path.startsWith('/') ? path : '/' + path);
}

async function parseBody(res) {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { error: text };
  }
}

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function request(path, { method = 'GET', body, token, isForm = false } = {}) {
  const headers = {};
  if (!isForm) headers['Content-Type'] = 'application/json';
  if (token) headers['Authorization'] = `Bearer ${token}`;
  let res;
  try {
    res = await fetch(API_BASE + path, {
      method,
      headers,
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('Could not reach the server. Is the backend running?', 0);
  }
  const data = await parseBody(res);
  if (!res.ok) {
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status);
  }
  return data;
}

// Download a file (CSV export) with auth; triggers a browser save.
export async function downloadFile(path, token, filename) {
  const res = await fetch(API_BASE + path, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    const data = await parseBody(res);
    throw new ApiError(data.error || `Download failed (${res.status})`, res.status);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// ---------- Auth (org) ----------
export const authApi = {
  register: (formData) => request('/auth/register', { method: 'POST', body: formData, isForm: true }),
  login: (email, password) =>
    request('/auth/login', { method: 'POST', body: { email, password } }),
  me: (token) => request('/auth/me', { token }),
  updateProfile: (token, formData) =>
    request('/auth/profile', { method: 'PUT', body: formData, token, isForm: true }),
};

// ---------- Org ----------
export const orgApi = {
  dashboard: (token) => request('/org/dashboard', { token }),
  listEvents: (token, status) =>
    request('/org/events' + (status ? `?status=${encodeURIComponent(status)}` : ''), { token }),
  createEvent: (token, body) => request('/org/events', { method: 'POST', body, token }),
  getEvent: (token, id) => request(`/org/events/${id}`, { token }),
  updateEvent: (token, id, body) => request(`/org/events/${id}`, { method: 'PUT', body, token }),
  deleteEvent: (token, id) => request(`/org/events/${id}`, { method: 'DELETE', token }),
  publish: (token, id) => request(`/org/events/${id}/publish`, { method: 'POST', token }),
  unpublish: (token, id) => request(`/org/events/${id}/unpublish`, { method: 'POST', token }),
  close: (token, id) => request(`/org/events/${id}/close`, { method: 'POST', token }),
  cancel: (token, id) => request(`/org/events/${id}/cancel`, { method: 'POST', token }),
  uploadBanner: (token, id, file) => {
    const fd = new FormData();
    fd.append('banner', file);
    return request(`/org/events/${id}/banner`, { method: 'POST', body: fd, token, isForm: true });
  },
  uploadLogo: (token, id, file) => {
    const fd = new FormData();
    fd.append('logo', file);
    return request(`/org/events/${id}/logo`, { method: 'POST', body: fd, token, isForm: true });
  },
  listRegistrations: (token, id, params = {}) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== '' && v != null) q.set(k, v);
    const s = q.toString();
    return request(`/org/events/${id}/registrations${s ? '?' + s : ''}`, { token });
  },
  eventStats: (token, id) => request(`/org/events/${id}/stats`, { token }),
  checkIn: (token, eventId, regId) =>
    request(`/org/events/${eventId}/registrations/${regId}/check-in`, { method: 'POST', token }),
  cancelRegistration: (token, eventId, regId) =>
    request(`/org/events/${eventId}/registrations/${regId}`, { method: 'DELETE', token }),
  exportCsv: (token, id, filename) =>
    downloadFile(`/org/events/${id}/registrations/export`, token, filename),
};

// ---------- Public ----------
export const publicApi = {
  listEvents: () => request('/public/events'),
  getEvent: (slug) => request(`/public/events/${encodeURIComponent(slug)}`),
  uploadFieldFile: (slug, file, fieldKey) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('fieldKey', fieldKey);
    return request(`/public/events/${encodeURIComponent(slug)}/upload`, {
      method: 'POST',
      body: fd,
      isForm: true,
    });
  },
  register: (slug, body) =>
    request(`/public/events/${encodeURIComponent(slug)}/register`, { method: 'POST', body }),
  getTicket: (registrationId) => request(`/public/tickets/${encodeURIComponent(registrationId)}`),
};

// ---------- Admin ----------
export const adminApi = {
  login: (email, password) =>
    request('/admin/login', { method: 'POST', body: { email, password } }),
  me: (token) => request('/admin/me', { token }),
  stats: (token) => request('/admin/stats', { token }),
  listOrgs: (token) => request('/admin/orgs', { token }),
  activateOrg: (token, id) => request(`/admin/orgs/${id}/activate`, { method: 'POST', token }),
  deactivateOrg: (token, id) => request(`/admin/orgs/${id}/deactivate`, { method: 'POST', token }),
  listEvents: (token) => request('/admin/events', { token }),
  takedownEvent: (token, id) => request(`/admin/events/${id}/takedown`, { method: 'POST', token }),
  restoreEvent: (token, id) => request(`/admin/events/${id}/restore`, { method: 'POST', token }),
};
