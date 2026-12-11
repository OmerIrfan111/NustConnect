/** reviews server manifest. Mounted at /api/reviews. See docs/modules/reviews/README.md. */
const express = require('express');
const { requireAuth } = require('../auth/session');
const reviews = require('./controllers/reviewController');
const opportunities = require('./controllers/opportunityController');
const { searchProvider, summaryProvider, moderationHooks, deleteUserData } = require('./providers');

const router = express.Router();

router.get('/ping', (req, res) => res.json({ ok: true, slug: 'reviews' }));

router.get('/entities', requireAuth, reviews.listEntities);
router.get('/popular', requireAuth, reviews.popular);
router.get('/reviews', requireAuth, reviews.listReviews);
router.post('/reviews', requireAuth, reviews.createReview);
router.get('/reviews/:id', requireAuth, reviews.getReview);

// Opportunities board (FR-5)
router.get('/opportunities', requireAuth, opportunities.listOpportunities);
router.post('/opportunities', requireAuth, opportunities.createOpportunity);
router.get('/opportunities/:id', requireAuth, opportunities.getOpportunity);
router.patch('/opportunities/:id', requireAuth, opportunities.updateOpportunity);
router.delete('/opportunities/:id', requireAuth, opportunities.deleteOpportunity);

module.exports = { slug: 'reviews', router, searchProvider, summaryProvider, moderationHooks, deleteUserData };
