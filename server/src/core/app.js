/** Express app factory. Kept free of listen()/DB so tests can build it directly. */
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const cors = require('cors');
const cookieParser = require('cookie-parser');

const config = require('./config');
const { loadModules } = require('./loader');
const { notFound, errorHandler } = require('./errors');
const { dbState } = require('./db');
const { apiLimiters } = require('./limits');

/**
 * Azure App Service sends `X-Forwarded-For: 203.0.113.7:51234`. The port changes with every connection, so without this
 * each request would look like a new visitor and the per-IP rate limits would never trigger.
 */
function stripForwardedPorts(req, res, next) {
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) {
    req.headers['x-forwarded-for'] = String(forwarded)
      .split(',')
      .map((ip) => ip.trim().replace(/^(\d+\.\d+\.\d+\.\d+):\d+$/, '$1').replace(/^\[([^\]]+)\](:\d+)?$/, '$1'))
      .join(', ');
  }
  next();
}

function createApp({ modulesDir } = {}) {
  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', config.trustProxy);
  app.use(stripForwardedPorts);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          // Cloudinary photos, OpenStreetMap tiles (campus map), blob: previews of files picked in forms.
          'img-src': ["'self'", 'data:', 'blob:', 'https://res.cloudinary.com', 'https://*.tile.openstreetmap.org', 'https://tile.openstreetmap.org'],
          'upgrade-insecure-requests': config.isProduction ? [] : null,
        },
      },
    }),
  );
  app.use(compression()); // gzip/brotli: cuts the first page load to about a third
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

  // Production: serve the built React app from the same origin, with index.html for client-side routes.
  if (config.isProduction && fs.existsSync(path.join(config.clientDist, 'index.html'))) {
    // Files in /assets have a content hash in their name, so browsers can keep them for good.
    app.use('/assets', express.static(path.join(config.clientDist, 'assets'), { immutable: true, maxAge: '1y' }), notFound);
    app.use(express.static(config.clientDist, { index: false, maxAge: '1h' }));
    app.get(/^\/(?!api\/|uploads\/).*/, (req, res) => res.sendFile(path.join(config.clientDist, 'index.html')));
  }

  app.use(errorHandler);
  return app;
}

module.exports = { createApp, stripForwardedPorts };
