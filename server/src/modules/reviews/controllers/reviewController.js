const mongoose = require('mongoose');
const { HttpError } = require('../../../core/errors');
const Entity = require('../models/Entity');
const Review = require('../models/Review');
const { validateReview, validateReviewUpdate, buildReviewFilter, REVIEW_SORTS, TYPES } = require('../validation');
const { notifyUser } = require('../notifyHelper');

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
    Review.find(filter)
      .sort(REVIEW_SORTS[req.query.sort] || REVIEW_SORTS.newest)
      .limit(limit),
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

/** Average, count and the 1–5 star distribution of one entity's visible reviews. */
async function detailedStats(entityId) {
  const rows = await Review.aggregate([
    { $match: { hidden: { $ne: true }, entityId } },
    { $group: { _id: '$rating', n: { $sum: 1 } } },
  ]);
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let total = 0;
  let sum = 0;
  for (const r of rows) {
    distribution[r._id] = r.n;
    total += r.n;
    sum += r._id * r.n;
  }
  return { avgRating: total ? round1(sum / total) : null, reviewCount: total, distribution };
}

async function findEntity(id) {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(404, 'Not found');
  const entity = await Entity.findById(id);
  if (!entity) throw new HttpError(404, 'Not found');
  return entity;
}

/** GET /entities/:id: the entity page (rating summary, star distribution, my review if any). */
async function getEntity(req, res) {
  const entity = await findEntity(req.params.id);
  const id = String(entity._id);
  const [stats, mine] = await Promise.all([detailedStats(id), Review.findOne({ entityId: id, authorId: req.user.id })]);
  res.json({ entity: entity.toPublic(stats), distribution: stats.distribution, myReviewId: mine ? String(mine._id) : null });
}

/** GET /compare?ids=a,b: two entities side by side (same tab only, so the comparison is meaningful). */
async function compare(req, res) {
  const ids = String(req.query.ids || '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  if (ids.length !== 2 || ids[0] === ids[1]) throw new HttpError(400, 'Choose two different places or people to compare');
  const entities = await Promise.all(ids.map(findEntity));
  if (entities[0].type !== entities[1].type) throw new HttpError(400, 'Compare two items from the same tab');
  const out = [];
  for (const e of entities) {
    const id = String(e._id);
    const stats = await detailedStats(id);
    const top = await Review.find({ entityId: id, hidden: { $ne: true } })
      .sort(REVIEW_SORTS.helpful)
      .limit(1);
    out.push({
      entity: e.toPublic(stats),
      distribution: stats.distribution,
      topReview: top[0] ? top[0].toPublic(req.user.id) : null,
    });
  }
  res.json({ compare: out });
}

async function findVisibleReview(id, user) {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(404, 'Review not found');
  const review = await Review.findById(id);
  if (!review || (review.hidden && !isStaff(user))) throw new HttpError(404, 'Review not found');
  return review;
}

/** PATCH /reviews/:id: the author edits their review (rating, title, text, anonymous). */
async function updateReview(req, res) {
  const review = await findVisibleReview(req.params.id, req.user);
  if (review.authorId !== req.user.id) throw new HttpError(403, 'You can only edit your own review');
  const data = validateReviewUpdate(req.body, review);
  const updated = await Review.findByIdAndUpdate(review._id, { $set: { ...data, editedAt: new Date() } }, { new: true });
  res.json({ review: updated.toPublic(req.user.id) });
}

/** DELETE /reviews/:id: the author (or an admin) removes a review; the averages update on the next read. */
async function deleteReview(req, res) {
  const review = await findVisibleReview(req.params.id, req.user);
  if (review.authorId !== req.user.id && req.user.role !== 'admin')
    throw new HttpError(403, 'You can only delete your own review');
  await Review.deleteOne({ _id: review._id });
  res.status(204).end();
}

/**
 * POST / DELETE /reviews/:id/helpful: mark a review helpful, or take the vote back. One vote per student, never on your
 * own review. The voter list never leaves the server. The author hears about the first vote of each review.
 */
async function voteHelpful(req, res) {
  const review = await findVisibleReview(req.params.id, req.user);
  if (review.authorId === req.user.id) throw new HttpError(409, 'You cannot vote on your own review');
  const add = req.method === 'POST';
  const updated = add
    ? await Review.findOneAndUpdate(
        { _id: review._id, helpfulIds: { $ne: req.user.id } },
        { $push: { helpfulIds: req.user.id }, $inc: { helpfulCount: 1 } },
        { new: true },
      )
    : await Review.findOneAndUpdate(
        { _id: review._id, helpfulIds: req.user.id },
        { $pull: { helpfulIds: req.user.id }, $inc: { helpfulCount: -1 } },
        { new: true },
      );
  const current = updated || (await Review.findById(review._id));
  if (add && updated && updated.helpfulCount === 1) {
    await notifyUser(review.authorId, {
      type: 'reviews',
      title: 'Your review helped someone',
      body: `A student found your review "${review.title}" helpful.`,
      link: `/reviews/${review._id}`,
    });
  }
  res.json({ helpfulCount: current.helpfulCount || 0, votedHelpful: add });
}

module.exports = {
  listEntities,
  popular,
  listReviews,
  getReview,
  createReview,
  getEntity,
  compare,
  updateReview,
  deleteReview,
  voteHelpful,
};
