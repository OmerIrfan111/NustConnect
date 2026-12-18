/** rideshare server manifest. Mounted at /api/rideshare. See docs/modules/rideshare/README.md. */
const express = require('express');
const { requireAuth } = require('../auth/session');
const rides = require('./controllers/rideController');
const trips = require('./controllers/tripController');
const { searchProvider, summaryProvider, moderationHooks, deleteUserData } = require('./providers');

const router = express.Router();

router.get('/ping', (req, res) => res.json({ ok: true, slug: 'rideshare' }));

router.get('/rides', requireAuth, rides.listRides);
router.post('/rides', requireAuth, rides.createRide);
router.get('/rides/:id', requireAuth, rides.getRide);
router.post('/rides/:id/requests', requireAuth, rides.requestSeat);
router.patch('/rides/:id', requireAuth, rides.updateRide);
router.post('/rides/:id/cancel', requireAuth, rides.cancelRide);
router.patch('/requests/:requestId', requireAuth, rides.updateRequest);
router.get('/mine', requireAuth, rides.myRides);

router.get('/trips', requireAuth, trips.listTrips);
router.post('/trips', requireAuth, trips.createTrip);
router.get('/trips/:id', requireAuth, trips.getTrip);
router.patch('/trips/:id', requireAuth, trips.updateTrip);
router.post('/trips/:id/cancel', requireAuth, trips.cancelTrip);
router.post('/trips/:id/invite', requireAuth, trips.inviteToTrip);
router.post('/trips/:id/rsvp', requireAuth, trips.rsvpTrip);

module.exports = { slug: 'rideshare', router, searchProvider, summaryProvider, moderationHooks, deleteUserData };
