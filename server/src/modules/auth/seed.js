/**
 * Seed data for auth. Run: npm run seed -- auth.
 *
 * Creates (or resets) one verified demo account per role so every feature can be tried without editing the database:
 *   demo.student@students.nust.edu.pk   student
 *   demo.alumni@students.nust.edu.pk    alumni
 *   demo.moderator@nust.edu.pk          moderator
 *   demo.admin@nust.edu.pk              admin
 * Password: SEED_DEMO_PASSWORD from .env, or "Demo12345" in development. Refuses to run in production without SEED_DEMO_PASSWORD.
 * Their mailboxes do not exist, so email notifications are off (a digest to them would only bounce).
 * Idempotent: matched by email, so re-running resets these accounts and leaves every other user alone.
 */
const bcrypt = require('bcrypt');
const User = require('./models/User');

const DEV_PASSWORD = 'Demo12345';

const DEMO_USERS = [
  {
    name: 'Demo Student',
    email: 'demo.student@students.nust.edu.pk',
    role: 'student',
    department: 'SEECS',
    batch: '2023',
  },
  {
    name: 'Demo Alumni',
    email: 'demo.alumni@students.nust.edu.pk',
    role: 'alumni',
    department: 'SMME',
    batch: '2019',
    alumniStatus: 'approved',
    alumniGradYear: '2023',
  },
  {
    name: 'Demo Moderator',
    email: 'demo.moderator@nust.edu.pk',
    role: 'moderator',
    department: 'Student Affairs',
    batch: 'Staff',
  },
  { name: 'Demo Admin', email: 'demo.admin@nust.edu.pk', role: 'admin', department: 'IT', batch: 'Staff' },
];

function demoPassword(env = process.env) {
  if (env.SEED_DEMO_PASSWORD) return env.SEED_DEMO_PASSWORD;
  if (env.NODE_ENV === 'production') {
    throw new Error('auth seed: set SEED_DEMO_PASSWORD to seed demo accounts in production');
  }
  return DEV_PASSWORD;
}

async function seed() {
  const password = demoPassword();
  const passwordHash = await bcrypt.hash(password, 10);

  for (const { email, ...fields } of DEMO_USERS) {
    await User.findOneAndUpdate(
      { email },
      {
        $set: { ...fields, email, passwordHash, verified: true, suspended: false, failedLogins: 0, lockedUntil: null, 'settings.emailNotifications': false },
        $setOnInsert: { warnings: [] },
      },
      { upsert: true, runValidators: true, setDefaultsOnInsert: true },
    );
  }
  const shown = process.env.SEED_DEMO_PASSWORD ? '(SEED_DEMO_PASSWORD)' : `"${DEV_PASSWORD}"`;
  console.log(`[seed] auth: ${DEMO_USERS.length} demo accounts (one per role), password ${shown}`);
}

module.exports = seed;
module.exports.DEMO_USERS = DEMO_USERS;
module.exports.demoPassword = demoPassword;
