/** marketplace server manifest: BASE STUB. Replace this file when the module is built; keep `slug` and `router`. See docs/CONTRACTS.md §1. */
const express = require('express');

const router = express.Router();
router.get('/ping', (req, res) => res.json({ ok: true, slug: 'marketplace' }));

module.exports = {
  slug: 'marketplace',
  router,
  // searchProvider: async (q, { limit }) => [],
  // summaryProvider: async (userId) => ({ stat: { label: '', value: 0 }, recent: [] }),
  // moderationHooks: { hide: async (id) => {}, restore: async (id) => {} },
};
