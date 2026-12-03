/** rideshare server manifest. Mounted at /api/rideshare. See docs/modules/rideshare/README.md. */
const express = require('express');
const { requireAuth } = require('../auth/session');
const rides = require('./controllers/rideController');
const { searchProvider, summaryProvider, moderationHooks, deleteUserData } = require('./providers');

const router = express.Router();

router.get('/ping', (req, res) => res.json({ ok: true, slug: 'rideshare' }));

router.get('/rides', requireAuth, rides.listRides);
router.post('/rides', requireAuth, rides.createRide);
router.get('/rides/:id', requireAuth, rides.getRide);
router.post('/rides/:id/requests', requireAuth, rides.requestSeat);

module.exports = { slug: 'rideshare', router, searchProvider, summaryProvider, moderationHooks, deleteUserData };
