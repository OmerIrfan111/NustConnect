/**
 * Central server configuration. Reads the repo-root `.env` (shared with the client) once.
 * Modules read settings from here instead of touching process.env directly.
 */
const path = require('node:path');
const dotenv = require('dotenv');

// Tests (Jest sets NODE_ENV=test) never read the developer's .env, so they behave the same on every machine and in CI.
if (process.env.NODE_ENV !== 'test') {
  dotenv.config({ path: path.resolve(__dirname, '../../../.env'), quiet: true });
}

const env = process.env;
const list = (value, fallback) =>
  (value ?? fallback)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

const ROLES = ['student', 'alumni', 'moderator', 'admin'];

/** TRUST_PROXY: empty = off, "true"/"false", a hop count ("1"), or a list of addresses/subnets. */
function parseTrustProxy(value) {
  if (value === undefined || value === '') return false;
  if (value === 'true' || value === 'false') return value === 'true';
  if (/^\d+$/.test(value)) return Number(value);
  return value;
}

const config = {
  env: env.NODE_ENV || 'development',
  isProduction: env.NODE_ENV === 'production',
  isTest: env.NODE_ENV === 'test',
  port: Number(env.PORT) || 5000,
  mongoUri: env.MONGODB_URI || 'mongodb://127.0.0.1:27017/nustconnect',
  clientUrl: env.CLIENT_URL || 'http://localhost:5173',
  jwtSecret: env.JWT_SECRET || 'dev-only-secret-change-me',
  jwtExpiresIn: env.JWT_EXPIRES_IN || '7d',
  allowedEmailDomains: list(env.ALLOWED_EMAIL_DOMAINS, 'nust.edu.pk,students.nust.edu.pk'),
  uploadDir: path.resolve(__dirname, '../..', env.UPLOAD_DIR || 'uploads'),
  maxUploadMb: Number(env.MAX_UPLOAD_MB) || 5,
  // cloudinary://<api_key>:<api_secret>@<cloud_name>. Set in production so uploads survive restarts (core/storage.js).
  cloudinaryUrl: env.CLOUDINARY_URL || '',
  // Built client served by Express in production (one origin, so auth cookies stay first-party).
  clientDist: path.resolve(__dirname, '../../../client/dist'),
  rateLimit: {
    windowMs: Number(env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
    max: Number(env.RATE_LIMIT_MAX) || 300, // per session (signed in) or per IP (guests)
    ipMax: Number(env.RATE_LIMIT_IP_MAX) || 5000, // ceiling per IP address, whatever the sessions
  },
  // Express `trust proxy` setting. Set it when running behind a reverse proxy (e.g. 1 for one hop) so req.ip is the client.
  trustProxy: parseTrustProxy(env.TRUST_PROXY),
  // Daily background jobs (core/scheduler.js). DAILY_JOBS=false turns them off.
  dailyJobs: env.DAILY_JOBS !== 'false',
  // Name of the httpOnly session cookie (set by the auth module, read by the core rate limiter).
  sessionCookie: 'nc_token',
  // Dev fake-auth switch, shared with the client (same variable names).
  roles: ROLES,
  fakeAuth: env.VITE_DEV_FAKE_AUTH === 'true',
  fakeRole: ROLES.includes(env.VITE_DEV_FAKE_ROLE) ? env.VITE_DEV_FAKE_ROLE : 'student',
  smtp: {
    host: env.SMTP_HOST || '',
    port: Number(env.SMTP_PORT) || 587,
    user: env.SMTP_USER || '',
    pass: env.SMTP_PASS || '',
    from: env.MAIL_FROM || 'NUSTConnect <no-reply@nustconnect.local>',
  },
};

module.exports = config;
