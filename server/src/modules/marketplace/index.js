/** marketplace server manifest. Mounted at /api/marketplace. See docs/modules/marketplace/README.md. */
const express = require('express');
const { requireAuth } = require('../auth/session');
const items = require('./controllers/itemController');
const { searchProvider, summaryProvider, moderationHooks, deleteUserData } = require('./providers');

const router = express.Router();

router.get('/ping', (req, res) => res.json({ ok: true, slug: 'marketplace' }));

router.get('/items', requireAuth, items.listItems);
router.post('/items', requireAuth, items.handleUpload, items.createItem);
router.get('/items/:id', requireAuth, items.getItem);
router.patch('/items/:id/status', requireAuth, items.updateStatus);
router.delete('/items/:id', requireAuth, items.deleteItem);
router.post('/items/:id/interest', requireAuth, items.contactSeller);

module.exports = { slug: 'marketplace', router, searchProvider, summaryProvider, moderationHooks, deleteUserData };
