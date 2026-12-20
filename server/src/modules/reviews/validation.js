/** Pure validation and query building for the Review Hub and Opportunities board (no database access, unit-tested directly). */
const mongoose = require('mongoose');
const { HttpError } = require('../../core/errors');
const { TYPES } = require('./models/Entity');
const { OPPORTUNITY_TYPES } = require('./models/Opportunity');

const PKT_OFFSET = '+05:00';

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

/** Edit own review: any of rating, title, body, anonymous. Fields not sent keep their values. */
function validateReviewUpdate(body = {}, existing = {}) {
  const merged = {
    entityId: String(existing.entityId),
    rating: body.rating !== undefined ? body.rating : existing.rating,
    title: body.title !== undefined ? body.title : existing.title,
    body: body.body !== undefined ? body.body : existing.body,
    anonymous: body.anonymous !== undefined ? body.anonymous : existing.anonymous,
  };
  const { rating, title, body: text, anonymous } = validateReview(merged);
  return { rating, title, body: text, anonymous };
}

/** Review list orders. */
const REVIEW_SORTS = {
  newest: { createdAt: -1 },
  helpful: { helpfulCount: -1, createdAt: -1 },
  highest: { rating: -1, createdAt: -1 },
  lowest: { rating: 1, createdAt: -1 },
};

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

/**
 * Parses a deadline value. A plain YYYY-MM-DD date from `<input type="date">` means end of that day in Pakistan time,
 * so an opportunity stays open throughout its deadline date.
 */
function parseDeadline(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const d = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T23:59:59${PKT_OFFSET}`) : new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Accepts http(s) URLs or mailto: addresses; rejects javascript:/data: or invalid strings. */
function isValidApplyLink(raw) {
  if (!raw || raw.length > 400) return false;
  if (/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(raw)) return true;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/** Validates creating or editing an Opportunity (`partial: true` for PATCH). */
function validateOpportunity(body = {}, { partial = false, now = Date.now() } = {}) {
  const errors = {};
  const out = {};

  if (!partial || body.type !== undefined) {
    const type = clean(body.type, 20).toLowerCase();
    if (!OPPORTUNITY_TYPES.includes(type)) errors.type = 'Choose internship, job or referral';
    else out.type = type;
  }

  if (!partial || body.title !== undefined) {
    const title = clean(body.title, 120);
    if (title.length < 3) errors.title = 'Give the opportunity a title (at least 3 characters)';
    else out.title = title;
  }

  if (!partial || body.organization !== undefined) {
    const organization = clean(body.organization, 120);
    if (organization.length < 2) errors.organization = 'Enter the company, lab or organization name';
    else out.organization = organization;
  }

  if (!partial || body.location !== undefined) {
    const location = clean(body.location, 120);
    if (location.length < 2) errors.location = 'Enter a location (for example Islamabad or Remote)';
    else out.location = location;
  }

  if (!partial || body.description !== undefined) {
    const description = String(body.description ?? '')
      .trim()
      .slice(0, 2500);
    if (description.length < 15) errors.description = 'Describe the role and requirements (at least 15 characters)';
    else out.description = description;
  }

  if (!partial || body.applyLink !== undefined) {
    const applyLink = String(body.applyLink ?? '').trim().slice(0, 400);
    if (!isValidApplyLink(applyLink)) {
      errors.applyLink = 'Enter a valid https:// URL or mailto: email link';
    } else {
      out.applyLink = applyLink;
    }
  }

  if (!partial || body.deadline !== undefined) {
    const deadline = parseDeadline(body.deadline);
    if (!deadline) {
      errors.deadline = 'Choose a valid application deadline';
    } else if (!partial && deadline.getTime() <= now) {
      errors.deadline = 'Deadline must be in the future';
    } else {
      out.deadline = deadline;
    }
  }

  if (Object.keys(errors).length) throw new HttpError(400, Object.values(errors)[0], errors);
  if (partial && Object.keys(out).length === 0) throw new HttpError(400, 'Nothing to update');
  return out;
}

/**
 * MongoDB filter for GET /api/reviews/opportunities.
 * Query keys: type (`internship`|`job`|`referral`), q (text search), open (`true` hides past deadlines), mine (`true`).
 */
function buildOpportunityFilter(query = {}, { staff = false, userId = null, now = new Date() } = {}) {
  const filter = {};
  if (!staff) filter.hidden = { $ne: true };

  const type = clean(query.type, 20).toLowerCase();
  if (OPPORTUNITY_TYPES.includes(type)) filter.type = type;

  if (query.open === 'true' || query.open === true) {
    filter.deadline = { $gte: now instanceof Date ? now : new Date(now) };
  }

  if ((query.mine === 'true' || query.mine === true) && userId) {
    filter.postedById = userId;
  }

  const q = clean(query.q, 80);
  if (q) {
    const re = { $regex: escapeRegex(q), $options: 'i' };
    filter.$or = [{ title: re }, { organization: re }, { description: re }, { location: re }];
  }
  return filter;
}

module.exports = {
  validateReview,
  validateReviewUpdate,
  REVIEW_SORTS,
  clean,
  escapeRegex,
  buildReviewFilter,
  TYPES,
  OPPORTUNITY_TYPES,
  PKT_OFFSET,
  parseDeadline,
  isValidApplyLink,
  validateOpportunity,
  buildOpportunityFilter,
};
