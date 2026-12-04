/** Registry members for reviews (docs/CONTRACTS.md §3): search, summary, moderation, delete-my-data. */
const mongoose = require('mongoose');
const Review = require('./models/Review');
const Entity = require('./models/Entity');

const canQuery = (Model) => !Model.db || Model.db.readyState === 1;
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Places / people by name (link to their reviews) and reviews by title or text. */
async function searchProvider(q, { limit = 10 } = {}) {
  const safe = escapeRegex(String(q || '').trim());
  if (!safe || !canQuery(Review)) return [];
  const re = { $regex: safe, $options: 'i' };
  const [entities, reviews] = await Promise.all([
    Entity.find({ name: re }).sort({ name: 1 }).limit(limit).lean(),
    Review.find({ hidden: { $ne: true }, $or: [{ title: re }, { body: re }] })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean(),
  ]);
  return [
    ...entities.map((e) => ({
      id: String(e._id),
      title: e.name,
      snippet: `${e.type[0].toUpperCase()}${e.type.slice(1)} · see reviews`,
      type: 'place',
      url: `/reviews?type=${e.type}&entityId=${e._id}`,
    })),
    ...reviews.map((r) => ({
      id: String(r._id),
      title: r.title,
      snippet: `${r.entityName} · ${r.rating}/5`,
      type: 'review',
      url: `/reviews/${r._id}`,
    })),
  ].slice(0, limit);
}

/** The user's own reviews (the dashboard's "Saved Reviews" card is a separate, not yet built feature). */
async function summaryProvider(userId, opts = {}) {
  if (!canQuery(Review)) return { stat: { label: 'My Reviews', value: 0 }, recent: [] };
  if (opts?.scope === 'all' || !userId) {
    return { stat: { label: 'Reviews', value: await Review.countDocuments({ hidden: { $ne: true } }) }, recent: [] };
  }
  const [count, mine] = await Promise.all([
    Review.countDocuments({ authorId: userId }),
    Review.find({ authorId: userId }).sort({ createdAt: -1 }).limit(3).lean(),
  ]);
  return {
    stat: { label: 'My Reviews', value: count },
    recent: mine.map((r) => ({
      text: `You reviewed ${r.entityName} (${r.rating}/5)`,
      url: `/reviews/${r._id}`,
      at: r.createdAt,
    })),
  };
}

const setHidden = (hidden) => async (id) => {
  if (!canQuery(Review) || !mongoose.isValidObjectId(id)) return false;
  const res = await Review.updateOne({ _id: id }, { $set: { hidden } });
  return res.matchedCount > 0;
};

const moderationHooks = { targetTypes: ['review', 'reviews'], hide: setHidden(true), restore: setHidden(false) };

/** "Delete my data": remove the user's reviews. */
async function deleteUserData(userId) {
  if (!userId || !canQuery(Review)) return;
  await Review.deleteMany({ authorId: userId });
}

module.exports = { searchProvider, summaryProvider, moderationHooks, deleteUserData };
