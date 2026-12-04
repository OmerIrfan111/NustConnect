const mongoose = require('mongoose');
const { HttpError } = require('../../../core/errors');
const Entity = require('../models/Entity');
const Review = require('../models/Review');
const { validateReview, buildReviewFilter, TYPES } = require('../validation');

const isStaff = (user) => user && (user.role === 'moderator' || user.role === 'admin');
const round1 = (n) => (n == null ? null : Math.round(n * 10) / 10);

/** Average rating and review count per entity, computed by MongoDB (visible reviews only). */
async function statsFor(match = {}) {
  const rows = await Review.aggregate([
    { $match: { hidden: { $ne: true }, ...match } },
    { $group: { _id: '$entityId', avgRating: { $avg: '$rating' }, reviewCount: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [r._id, { avgRating: round1(r.avgRating), reviewCount: r.reviewCount }]));
}

/** GET /entities?type=: the places and people that can be reviewed, with their rating. */
async function listEntities(req, res) {
  const type = TYPES.includes(req.query.type) ? req.query.type : null;
  const entities = await Entity.find(type ? { type } : {}).sort({ name: 1 });
  const stats = await statsFor(type ? { entityType: type } : {});
  res.json({ entities: entities.map((e) => e.toPublic(stats.get(String(e._id)))) });
}

/** GET /popular?type=&limit=: "Popular on campus", the best rated entities (at least one review). */
async function popular(req, res) {
  const limit = Math.min(10, Math.max(1, Number(req.query.limit) || 4));
  const match = { hidden: { $ne: true } };
  if (TYPES.includes(req.query.type)) match.entityType = req.query.type;
  const rows = await Review.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$entityId',
        name: { $first: '$entityName' },
        type: { $first: '$entityType' },
        avgRating: { $avg: '$rating' },
        reviewCount: { $sum: 1 },
      },
    },
    { $sort: { avgRating: -1, reviewCount: -1, name: 1 } },
    { $limit: limit },
  ]);
  res.json({
    popular: rows.map((r) => ({
      id: r._id,
      name: r.name,
      type: r.type,
      avgRating: round1(r.avgRating),
      reviewCount: r.reviewCount,
    })),
  });
}

/** GET /reviews: WF-05 tabs and filter bar, newest first. */
async function listReviews(req, res) {
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const filter = buildReviewFilter(req.query, { staff: isStaff(req.user) });
  const [rows, total] = await Promise.all([
    Review.find(filter).sort({ createdAt: -1 }).limit(limit),
    Review.countDocuments(filter),
  ]);
  res.json({ reviews: rows.map((r) => r.toPublic(req.user.id)), total });
}

/** GET /reviews/:id: one review, with its entity's overall rating. */
async function getReview(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Review not found');
  const review = await Review.findById(req.params.id);
  if (!review || (review.hidden && !isStaff(req.user))) throw new HttpError(404, 'Review not found');
  const stats = (await statsFor({ entityId: review.entityId })).get(review.entityId) || {
    avgRating: null,
    reviewCount: 0,
  };
  res.json({ review: review.toPublic(req.user.id), entityStats: stats });
}

/** POST /reviews: Write a Review. One review per student per entity. */
async function createReview(req, res) {
  const data = validateReview(req.body);
  const entity = await Entity.findById(data.entityId);
  if (!entity) throw new HttpError(400, 'Choose what you are reviewing', { entityId: 'Unknown place or person' });

  if (await Review.exists({ entityId: data.entityId, authorId: req.user.id })) {
    throw new HttpError(409, `You have already reviewed ${entity.name}`);
  }
  try {
    const review = await Review.create({
      ...data,
      entityType: entity.type,
      entityName: entity.name,
      department: entity.department,
      authorId: req.user.id,
      authorName: req.user.name,
    });
    res.status(201).json({ review: review.toPublic(req.user.id) });
  } catch (err) {
    if (err?.code === 11000) throw new HttpError(409, `You have already reviewed ${entity.name}`);
    throw err;
  }
}

module.exports = { listEntities, popular, listReviews, getReview, createReview };
