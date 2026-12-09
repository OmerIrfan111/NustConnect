/** Pure validation and query building for the marketplace (no database access, so it is unit-tested directly). */
const { HttpError } = require('../../core/errors');
const { CATEGORIES, CONDITIONS, STATUSES, MAX_PRICE } = require('./models/Item');
const SkillPost = require('./models/SkillPost');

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

// ---------------------------------------------------------------- SkillSwap & Team Finder

/**
 * Turns a list or a comma separated string into clean skill tags: lower case, trimmed, 1 to 30 characters of letters, digits,
 * spaces and `+ # . -` (so "C++" and "ui design" work), no duplicates, at most MAX_SKILLS. Anything else is dropped.
 */
function normalizeSkills(input) {
  const raw = Array.isArray(input) ? input : typeof input === 'string' ? input.split(',') : [];
  const tags = [];
  for (const entry of raw) {
    const tag = clean(String(entry ?? '').toLowerCase(), 40);
    if (tag.length < 1 || tag.length > 30 || !/^[a-z0-9][a-z0-9 +#.-]*$/.test(tag)) continue;
    if (!tags.includes(tag)) tags.push(tag);
    if (tags.length === SkillPost.MAX_SKILLS) break;
  }
  return tags;
}

/**
 * Validates the SkillSwap post form. With `{ partial: true }` (an edit) only the fields that were sent are checked and returned,
 * and `status` (open / closed) is allowed too. The owner, hidden flag and sample flag can never be set from a request.
 */
function validateSkillPost(body = {}, { partial = false } = {}) {
  const errors = {};
  const out = {};
  const has = (k) => body[k] !== undefined;

  if (!partial || has('kind')) {
    const kind = clean(body.kind, 10);
    if (!SkillPost.KINDS.includes(kind)) errors.kind = 'Choose offer, request or team';
    else out.kind = kind;
  }
  if (!partial || has('title')) {
    const title = clean(body.title, 100);
    if (title.length < 3) errors.title = 'Give the post a title (at least 3 characters)';
    else out.title = title;
  }
  if (!partial || has('description')) {
    const description = String(body.description ?? '').trim().slice(0, 1500);
    if (description.length < 10) errors.description = 'Describe it in at least 10 characters';
    else out.description = description;
  }
  if (!partial || has('skills')) {
    const skills = normalizeSkills(body.skills);
    if (skills.length === 0) errors.skills = 'Add at least one skill, for example python or figma';
    else out.skills = skills;
  }
  if (!partial || has('contactPreference')) {
    const pref = has('contactPreference') ? clean(body.contactPreference, 10) : 'in-app';
    if (!SkillPost.CONTACTS.includes(pref)) errors.contactPreference = 'Choose how you would like to be contacted';
    else out.contactPreference = pref;
  }
  if (partial && has('status')) {
    const status = clean(body.status, 10);
    if (!SkillPost.STATUSES.includes(status)) errors.status = 'Status must be open or closed';
    else out.status = status;
  }

  if (Object.keys(errors).length) throw new HttpError(400, Object.values(errors)[0], errors);
  if (partial && Object.keys(out).length === 0) throw new HttpError(400, 'Nothing to update');
  return out;
}

/** Query keys: kind, skill, q, status (open | closed | all), mine. Open, visible posts by default. */
function buildSkillQuery(query = {}, { staff = false, userId } = {}) {
  const filter = {};
  if (!staff) filter.hidden = { $ne: true };

  const status = clean(query.status, 10);
  if (status !== 'all') filter.status = status === 'closed' ? 'closed' : 'open';

  const kind = clean(query.kind, 10);
  if (SkillPost.KINDS.includes(kind)) filter.kind = kind;
  const [skill] = normalizeSkills([query.skill]);
  if (skill) filter.skills = skill;
  if (query.mine === 'true' && userId) filter.ownerId = userId;

  const q = clean(query.q, 80);
  if (q) {
    const re = { $regex: escapeRegex(q), $options: 'i' };
    filter.$or = [{ title: re }, { description: re }, { skills: re }];
  }
  return { filter, sort: { createdAt: -1 } };
}

module.exports = { validateItem, validateStatus, buildItemQuery, SORTS, normalizeSkills, validateSkillPost, buildSkillQuery };

