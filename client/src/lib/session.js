// Session helpers — org and admin tokens are stored separately so an org
// token can never be sent to an admin route (and vice versa).
const ORG_TOKEN = 'evently_org_token';
const ORG_DATA = 'evently_org';
const ADMIN_TOKEN = 'evently_admin_token';
const ADMIN_DATA = 'evently_admin';

function read(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export const orgSession = {
  get token() {
    return localStorage.getItem(ORG_TOKEN);
  },
  get org() {
    return read(ORG_DATA);
  },
  save(token, org) {
    localStorage.setItem(ORG_TOKEN, token);
    if (org) localStorage.setItem(ORG_DATA, JSON.stringify(org));
  },
  clear() {
    localStorage.removeItem(ORG_TOKEN);
    localStorage.removeItem(ORG_DATA);
  },
  get loggedIn() {
    return !!localStorage.getItem(ORG_TOKEN);
  },
};

export const adminSession = {
  get token() {
    return localStorage.getItem(ADMIN_TOKEN);
  },
  get admin() {
    return read(ADMIN_DATA);
  },
  save(token, admin) {
    localStorage.setItem(ADMIN_TOKEN, token);
    if (admin) localStorage.setItem(ADMIN_DATA, JSON.stringify(admin));
  },
  clear() {
    localStorage.removeItem(ADMIN_TOKEN);
    localStorage.removeItem(ADMIN_DATA);
  },
  get loggedIn() {
    return !!localStorage.getItem(ADMIN_TOKEN);
  },
};
