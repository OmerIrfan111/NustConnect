/**
 * Daily jobs. Modules declare them in their manifest (docs/CONTRACTS.md §3):
 *
 *   dailyJobs: [{ name: 'bill-reminders', order: 10, run: async ({ registry, now }) => result }]
 *
 * The server checks shortly after it starts and then every hour, and runs each job that has not run for about a day.
 * The time of the last run is kept in MongoDB (`core_jobs`), not in memory, because the free host sleeps when idle and
 * restarts often: a job that was missed while asleep runs soon after the next visitor wakes the server.
 *
 * A job is claimed in the database before it runs, so two server processes cannot both run it. If it fails, the claim is
 * released and the next check tries again.
 */
const mongoose = require('mongoose');

const HOUR = 60 * 60 * 1000;
const INTERVAL_MS = 23 * HOUR; // a little under a day, so hourly checks do not push the job later every day
const CHECK_EVERY_MS = HOUR;
const FIRST_CHECK_MS = 30 * 1000;

const JobRun =
  mongoose.models.CoreJob ||
  mongoose.model(
    'CoreJob',
    new mongoose.Schema({ _id: String, lastRunAt: Date }, { collection: 'core_jobs', versionKey: false }),
  );

/** Job state in MongoDB. `claim` is atomic: it resolves to true for exactly one caller per period. */
const mongoStore = {
  async claim(key, now) {
    try {
      await JobRun.updateOne(
        { _id: key, lastRunAt: { $not: { $gt: new Date(now.getTime() - INTERVAL_MS) } } },
        { $set: { lastRunAt: now } },
        { upsert: true },
      );
      return true;
    } catch (err) {
      if (err.code === 11000) return false; // the row exists but ran recently, so the upsert could not insert it
      throw err;
    }
  },
  release: (key, now) => JobRun.updateOne({ _id: key, lastRunAt: now }, { $set: { lastRunAt: null } }),
};

/** All jobs of all modules, lowest `order` first (reminders create notifications that the digest then emails). */
const jobsOf = (registry) =>
  [...registry.values()]
    .flatMap((m) => (m.dailyJobs || []).map((job) => ({ ...job, key: `${m.slug}:${job.name}` })))
    .sort((a, b) => (a.order ?? 100) - (b.order ?? 100));

/** Run every job that is due, one after another. Never throws: one broken job must not stop the others or the server. */
async function runDueJobs(registry, { now = new Date(), store = mongoStore } = {}) {
  const ran = [];
  for (const job of jobsOf(registry)) {
    try {
      if (!(await store.claim(job.key, now))) continue;
      try {
        const result = await job.run({ registry, now });
        ran.push(job.key);
        console.log(`[jobs] ${job.key} done ${JSON.stringify(result ?? {})}`);
      } catch (err) {
        await store.release(job.key, now);
        throw err;
      }
    } catch (err) {
      console.error(`[jobs] ${job.key} failed: ${err.message}`);
    }
  }
  return ran;
}

/** Start the checks. Returns a function that stops them. */
function startScheduler(registry, { isReady = () => mongoose.connection.readyState === 1 } = {}) {
  let running = false;
  const check = async () => {
    if (running || !isReady()) return;
    running = true;
    try {
      await runDueJobs(registry);
    } finally {
      running = false;
    }
  };
  const first = setTimeout(check, FIRST_CHECK_MS);
  const every = setInterval(check, CHECK_EVERY_MS);
  return () => {
    clearTimeout(first);
    clearInterval(every);
  };
}

module.exports = { startScheduler, runDueJobs, jobsOf, mongoStore, INTERVAL_MS };
