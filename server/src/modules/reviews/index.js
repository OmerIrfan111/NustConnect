/** reviews server manifest. Mounted at /api/reviews. See docs/modules/reviews/README.md. */
const express = require('express');
const { requireAuth } = require('../auth/session');
const reviews = require('./controllers/reviewController');
const opportunities = require('./controllers/opportunityController');
const alumni = require('./controllers/alumniController');
const { searchProvider, summaryProvider, moderationHooks, deleteUserData } = require('./providers');

const router = express.Router();

router.get('/ping', (req, res) => res.json({ ok: true, slug: 'reviews' }));

router.get('/entities', requireAuth, reviews.listEntities);
router.get('/entities/:id', requireAuth, reviews.getEntity);
router.get('/compare', requireAuth, reviews.compare);
router.get('/popular', requireAuth, reviews.popular);
router.get('/reviews', requireAuth, reviews.listReviews);
router.post('/reviews', requireAuth, reviews.createReview);
router.get('/reviews/:id', requireAuth, reviews.getReview);
router.patch('/reviews/:id', requireAuth, reviews.updateReview);
router.delete('/reviews/:id', requireAuth, reviews.deleteReview);
router.post('/reviews/:id/helpful', requireAuth, reviews.voteHelpful);
router.delete('/reviews/:id/helpful', requireAuth, reviews.voteHelpful);

// Alumni directory and mentorship (FR-12). /alumni/me before /alumni/:id.
router.get('/alumni', requireAuth, alumni.listAlumni);
router.get('/alumni/me', requireAuth, alumni.myProfile);
router.put('/alumni/me', requireAuth, alumni.saveProfile);
router.delete('/alumni/me', requireAuth, alumni.deleteProfile);
router.get('/alumni/:id', requireAuth, alumni.getAlumnus);
router.post('/alumni/:id/mentorship', requireAuth, alumni.requestMentorship);
router.get('/mentorship', requireAuth, alumni.myMentorship);
router.patch('/mentorship/:id', requireAuth, alumni.updateMentorship);

// Opportunities board (FR-5)
router.get('/opportunities', requireAuth, opportunities.listOpportunities);
router.post('/opportunities', requireAuth, opportunities.createOpportunity);
router.get('/opportunities/:id', requireAuth, opportunities.getOpportunity);
router.patch('/opportunities/:id', requireAuth, opportunities.updateOpportunity);
router.delete('/opportunities/:id', requireAuth, opportunities.deleteOpportunity);

module.exports = { slug: 'reviews', router, searchProvider, summaryProvider, moderationHooks, deleteUserData };
