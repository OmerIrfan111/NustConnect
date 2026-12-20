/** Server entry point: `npm run dev` / `npm start` in /server. */
const config = require('./config');
const { connectDb, disconnectDb } = require('./db');
const { createApp } = require('./app');
const { startScheduler } = require('./scheduler');

/** Refuse to start in production with development-only settings. */
function assertProductionConfig() {
  if (!config.isProduction) return;
  const problems = [];
  if (config.fakeAuth) problems.push('VITE_DEV_FAKE_AUTH must be false');
  if (!process.env.JWT_SECRET || config.jwtSecret.length < 32) problems.push('JWT_SECRET must be set (32+ characters)');
  if (!process.env.MONGODB_URI) problems.push('MONGODB_URI must be set');
  if (problems.length) throw new Error(`Production config: ${problems.join('; ')}`);
  if (!config.cloudinaryUrl) console.warn('[config] CLOUDINARY_URL not set: uploads go to local disk and vanish on restart.');
  if (!config.smtp.host) console.warn('[config] SMTP_HOST not set: emails are printed to the log, not sent.');
}

async function main() {
  assertProductionConfig();
  try {
    await connectDb();
  } catch (err) {
    if (config.isProduction) throw err;
    // In development the API still starts so module stubs can be worked on without MongoDB running.
    console.warn(`[db] could not connect to ${config.mongoUri} (${err.message}). Continuing without a database.`);
  }

  const app = createApp();
  const server = app.listen(config.port, () => {
    const slugs = [...app.locals.modules.keys()].join(', ');
    console.log(`[server] http://localhost:${config.port}  modules: ${slugs}`);
  });

  const stopScheduler = config.dailyJobs ? startScheduler(app.locals.modules) : () => {};

  const shutdown = async () => {
    stopScheduler();
    server.close();
    await disconnectDb().catch(() => {});
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
