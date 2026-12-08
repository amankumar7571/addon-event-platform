const express = require('express');
const jwt = require('jsonwebtoken');

// Verifies the JWT from the Authorization header and loads the org id.
// Every org route uses this; org isolation is enforced in the routes by
// always querying with org = req.orgId, never trusting a client-sent org id.
function authOrg(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Not signed in. Please log in.' });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET || 'dev-secret-change-me');
    if (payload.role && payload.role !== 'org') {
      return res.status(403).json({ error: 'This account cannot use organization routes.' });
    }
    req.orgId = payload.orgId;
    return next();
  } catch (e) {
    return res.status(401).json({ error: 'Session expired or invalid. Please log in again.' });
  }
}

// Verifies a platform-admin JWT (issued by /api/admin/login).
function authAdmin(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Admin sign-in required.' });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET || 'dev-secret-change-me');
    if (payload.role !== 'platform_admin' || !payload.adminId) {
      return res.status(403).json({ error: 'Admin access only.' });
    }
    req.adminId = payload.adminId;
    return next();
  } catch (e) {
    return res.status(401).json({ error: 'Session expired or invalid. Please log in again.' });
  }
}

module.exports = { authOrg, authAdmin };
