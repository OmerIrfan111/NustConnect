/** Pure validation and query building for the Review Hub (no database access, so it is unit-tested directly). */
const mongoose = require('mongoose');
const { HttpError } = require('../../core/errors');
const { TYPES } = require('./models/Entity');

const clean = (value, max) =>
  String(value ?? '')
    .trim()
    .replace(/[ \t]+/g, ' ')
    .slice(0, max);
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Validates the Write a Review form. */
function validateReview(body = {}) {
  const errors = {};
  const entityId = clean(body.entityId, 40);
  const rating = Number(body.rating);
  const title = clean(body.title, 100);
  const text = String(body.body ?? '')
    .trim()
    .slice(0, 2000);

  if (!mongoose.isValidObjectId(entityId)) errors.entityId = 'Choose what you are reviewing';
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) errors.rating = 'Give a rating from 1 to 5 stars';
  if (title.length < 3) errors.title = 'Add a short title (at least 3 characters)';
  if (text.length < 20) errors.body = 'Share a little more (at least 20 characters)';
  if (Object.keys(errors).length) throw new HttpError(400, Object.values(errors)[0], errors);
  // Anonymous unless the student explicitly unticks it (the prototype's default).
  return { entityId, rating, title, body: text, anonymous: body.anonymous !== false && body.anonymous !== 'false' };
}

/**
 * WF-05 tabs + filter bar as a MongoDB filter on reviews.
 * Query keys: type (tab), entityId (the Category select: a place or person), minRating, department, q (search).
 */
function buildReviewFilter(query = {}, { staff = false } = {}) {
  const filter = {};
  if (!staff) filter.hidden = { $ne: true };

  const type = clean(query.type, 12);
  if (TYPES.includes(type)) filter.entityType = type;

  const entityId = clean(query.entityId, 40);
  if (mongoose.isValidObjectId(entityId)) filter.entityId = entityId;

  const minRating = Number(query.minRating);
  if (Number.isInteger(minRating) && minRating >= 1 && minRating <= 5) filter.rating = { $gte: minRating };

  const department = clean(query.department, 40);
  if (department) filter.department = department;

  const q = clean(query.q, 80);
  if (q) {
    const re = { $regex: escapeRegex(q), $options: 'i' };
    filter.$or = [{ title: re }, { body: re }, { entityName: re }];
  }
  return filter;
}

module.exports = { validateReview, buildReviewFilter, TYPES };
