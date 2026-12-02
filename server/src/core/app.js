/** Express app factory. Kept free of listen()/DB so tests can build it directly. */
const fs = require('node:fs');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');

const config = require('./config');
const { loadModules } = require('./loader');
const { notFound, errorHandler } = require('./errors');
const { dbState } = require('./db');
const { apiLimiters } = require('./limits');

function createApp({ modulesDir } = {}) {
  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', config.trustProxy);

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({ origin: config.clientUrl, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(cookieParser());

  if (!config.isTest) {
    app.use('/api', ...apiLimiters(config.rateLimit, config.sessionCookie));
  }

  fs.mkdirSync(config.uploadDir, { recursive: true });
  app.use('/uploads', express.static(config.uploadDir));

  app.get('/api/health', (req, res) =>
    res.json({ ok: true, env: config.env, db: dbState(), uptime: Math.round(process.uptime()) }),
  );

  const { registry, warnings } = loadModules(app, modulesDir);
  app.locals.modules = registry;
  app.locals.loaderWarnings = warnings;

  app.use('/api', notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
