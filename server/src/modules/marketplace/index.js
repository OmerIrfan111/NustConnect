/** marketplace server manifest. Mounted at /api/marketplace. See docs/modules/marketplace/README.md. */
const express = require('express');
const { requireAuth } = require('../auth/session');
const items = require('./controllers/itemController');
const skills = require('./controllers/skillController');
const { searchProvider, summaryProvider, moderationHooks, deleteUserData } = require('./providers');

const router = express.Router();

router.get('/ping', (req, res) => res.json({ ok: true, slug: 'marketplace' }));

router.get('/items', requireAuth, items.listItems);
router.post('/items', requireAuth, items.handleUpload, items.createItem);
router.get('/items/:id', requireAuth, items.getItem);
router.patch('/items/:id', requireAuth, items.handleUpload, items.updateItem);
router.post('/items/:id/renew', requireAuth, items.renewItem);
router.patch('/items/:id/status', requireAuth, items.updateStatus);
router.delete('/items/:id', requireAuth, items.deleteItem);
router.post('/items/:id/interest', requireAuth, items.contactSeller);

// SkillSwap & Team Finder (FR-11)
router.get('/skills', requireAuth, skills.listPosts);
router.post('/skills', requireAuth, skills.createPost);
router.get('/skills/:id', requireAuth, skills.getPost);
router.patch('/skills/:id', requireAuth, skills.updatePost);
router.delete('/skills/:id', requireAuth, skills.deletePost);
router.post('/skills/:id/interest', requireAuth, skills.contactOwner);

module.exports = { slug: 'marketplace', router, searchProvider, summaryProvider, moderationHooks, deleteUserData };
