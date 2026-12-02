/**
 * Global API rate limiting, in two layers:
 *
 * 1. Per client (RATE_LIMIT_MAX per window): signed-in requests are counted per session (a hash of the session cookie),
 *    everyone else per IP. A campus network puts thousands of students behind one NAT address, so a per-IP budget alone
 *    would let one busy hostel lock everybody out.
 * 2. Per IP ceiling (RATE_LIMIT_IP_MAX per window, much higher): a cookie can be invented, so this caps what any single
 *    address can do no matter how many sessions it claims.
 *
 * Brute-force protection for login / register / reset lives in the auth module (its own limiter + account lockout).
 */
const crypto = require('node:crypto');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

const message = { status: 429, message: 'Too many requests, please try again later', error: 'Too many requests, please try again later' };

/** Limiter key: `s:<hash>` for a request carrying a session cookie, else `ip:<address>` (IPv6 grouped by subnet). */
function clientKey(req, sessionCookie) {
  const token = req.cookies?.[sessionCookie];
  if (token) return `s:${crypto.createHash('sha256').update(String(token)).digest('hex').slice(0, 32)}`;
  return `ip:${ipKeyGenerator(req.ip || '')}`;
}

function apiLimiters({ windowMs, max, ipMax }, sessionCookie) {
  const common = { windowMs, standardHeaders: 'draft-7', legacyHeaders: false, message };
  return [
    rateLimit({ ...common, limit: ipMax, keyGenerator: (req) => `ip:${ipKeyGenerator(req.ip || '')}` }),
    rateLimit({ ...common, limit: max, keyGenerator: (req) => clientKey(req, sessionCookie) }),
  ];
}

module.exports = { apiLimiters, clientKey };
