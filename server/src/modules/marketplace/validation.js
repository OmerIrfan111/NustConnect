/** Pure validation and query building for the marketplace (no database access, so it is unit-tested directly). */
const { HttpError } = require('../../core/errors');
const { CATEGORIES, CONDITIONS, STATUSES, MAX_PRICE } = require('./models/Item');

const clean = (value, max) =>
  String(value ?? '')
    .trim()
    .replace(/[ \t]+/g, ' ')
    .slice(0, max);
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Sort options for the results list. */
const SORTS = {
  newest: { createdAt: -1 },
  'price-asc': { price: 1, createdAt: -1 },
  'price-desc': { price: -1, createdAt: -1 },
};

/** Validates the Post an Item form (multipart fields arrive as strings). */
function validateItem(body = {}) {
  const errors = {};
  const title = clean(body.title, 100);
  const description = String(body.description ?? '')
    .trim()
    .slice(0, 2000);
  const category = clean(body.category, 20);
  const condition = clean(body.condition, 20);
  const price = Number(body.price);

  if (title.length < 3) errors.title = 'Give the item a name (at least 3 characters)';
  if (description.length < 10) errors.description = 'Describe the item in at least 10 characters';
  if (!CATEGORIES.includes(category)) errors.category = 'Choose a category';
  if (!CONDITIONS.includes(condition)) errors.condition = 'Choose the condition';
  if (body.price === undefined || body.price === '' || !Number.isInteger(price) || price < 0 || price > MAX_PRICE) {
    errors.price = 'Enter a whole price in PKR (0 for free)';
  }
  if (Object.keys(errors).length) throw new HttpError(400, Object.values(errors)[0], errors);
  return { title, description, category, condition, price };
}

function validateStatus(body = {}) {
  const status = clean(body.status, 20);
  if (!STATUSES.includes(status))
    throw new HttpError(400, 'Status must be available or sold', { status: 'Invalid status' });
  return status;
}

/**
 * Turns the Student Marketplace search, chips and filters (WF-04) into a MongoDB filter + sort.
 * Query keys: q, category, condition, minPrice, maxPrice, status (available | sold | all), sort, mine.
 */
function buildItemQuery(query = {}, { staff = false, userId } = {}) {
  const filter = {};
  if (!staff) filter.hidden = { $ne: true };

  const status = clean(query.status, 12);
  if (status !== 'all') filter.status = STATUSES.includes(status) ? status : 'available';

  if (query.mine === 'true' && userId) filter.sellerId = userId;

  const category = clean(query.category, 20);
  if (CATEGORIES.includes(category)) filter.category = category;
  const condition = clean(query.condition, 20);
  if (CONDITIONS.includes(condition)) filter.condition = condition;

  const price = {};
  const min = Number(query.minPrice);
  const max = Number(query.maxPrice);
  if (query.minPrice !== undefined && query.minPrice !== '' && Number.isFinite(min) && min >= 0) price.$gte = min;
  if (query.maxPrice !== undefined && query.maxPrice !== '' && Number.isFinite(max) && max >= 0) price.$lte = max;
  if (Object.keys(price).length) filter.price = price;

  const q = clean(query.q, 80);
  if (q) {
    const re = { $regex: escapeRegex(q), $options: 'i' };
    filter.$or = [{ title: re }, { description: re }];
  }

  const sort = SORTS[clean(query.sort, 12)] || SORTS.newest;
  return { filter, sort };
}

module.exports = { validateItem, validateStatus, buildItemQuery, SORTS };
