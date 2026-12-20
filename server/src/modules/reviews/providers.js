/** Registry members for reviews (docs/CONTRACTS.md §3): search, summary, moderation, delete-my-data. */
const mongoose = require('mongoose');
const Review = require('./models/Review');
const Entity = require('./models/Entity');
const Opportunity = require('./models/Opportunity');
const AlumniProfile = require('./models/AlumniProfile');
const Mentorship = require('./models/Mentorship');

const canQuery = (Model) => !Model.db || Model.db.readyState === 1;
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const OPP_LABEL = { internship: 'Internship', job: 'Job', referral: 'Referral' };

function formatShortDate(d) {
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Karachi' }).format(date);
}

function mapOpportunityResult(o) {
  const due = formatShortDate(o.deadline);
  return {
    id: String(o._id),
    title: o.title,
    snippet: `${o.organization} · ${OPP_LABEL[o.type] || o.type}${due ? ` · Deadline ${due}` : ''}`,
    type: 'opportunity',
    url: `/opportunities/${o._id}`,
  };
}

/**
 * Places / people by name, reviews by title/text, and open opportunities (`type: 'opportunity'`).
 * When `q` is empty and `type === 'opportunity'`, returns open opportunities ordered by soonest deadline
 * so the dashboard's "Recommended opportunities" widget (`GET /api/dashboard/recommended`) shows live data.
 */
async function searchProvider(q, { limit = 10, type } = {}) {
  const safe = escapeRegex(String(q || '').trim());
  const now = new Date();

  if (!safe) {
    if (type === 'opportunity' && canQuery(Opportunity)) {
      const openOpps = await Opportunity.find({ hidden: { $ne: true }, deadline: { $gte: now } })
        .sort({ deadline: 1, createdAt: -1 })
        .limit(limit)
        .lean();
      return openOpps.map(mapOpportunityResult);
    }
    return [];
  }

  const re = { $regex: safe, $options: 'i' };
  const [entities, reviews, opportunities, alumni] = await Promise.all([
    canQuery(Entity) && (!type || type === 'place')
      ? Entity.find({ name: re }).sort({ name: 1 }).limit(limit).lean()
      : [],
    canQuery(Review) && (!type || type === 'review')
      ? Review.find({ hidden: { $ne: true }, $or: [{ title: re }, { body: re }] })
          .sort({ createdAt: -1 })
          .limit(limit)
          .lean()
      : [],
    canQuery(Opportunity) && (!type || type === 'opportunity')
      ? Opportunity.find({
          hidden: { $ne: true },
          deadline: { $gte: now },
          $or: [{ title: re }, { organization: re }, { description: re }, { location: re }],
        })
          .sort({ deadline: 1 })
          .limit(limit)
          .lean()
      : [],
    canQuery(AlumniProfile) && (!type || type === 'alumni')
      ? AlumniProfile.find({
          hidden: { $ne: true },
          $or: [{ name: re }, { headline: re }, { company: re }, { skills: re }],
        })
          .sort({ name: 1 })
          .limit(limit)
          .lean()
      : [],
  ]);

  return [
    ...opportunities.map(mapOpportunityResult),
    ...entities.map((e) => ({
      id: String(e._id),
      title: e.name,
      snippet: `${e.type[0].toUpperCase()}${e.type.slice(1)} · see reviews`,
      type: 'place',
      url: `/reviews/place/${e._id}`,
    })),
    ...reviews.map((r) => ({
      id: String(r._id),
      title: r.title,
      snippet: `${r.entityName} · ${r.rating}/5`,
      type: 'review',
      url: `/reviews/${r._id}`,
    })),
    ...alumni.map((a) => ({
      id: String(a._id),
      title: a.name,
      snippet: `Alumni · ${a.headline}`,
      type: 'alumni',
      url: `/alumni/${a._id}`,
    })),
  ].slice(0, limit);
}

/**
 * Summary contract:
 * - Platform-wide (`scope: 'all'` or no user): open opportunities + visible reviews count.
 * - Per user: open opportunities count on the board + recent reviews and opportunities posted by the user.
 */
async function summaryProvider(userId, opts = {}) {
  const now = new Date();
  const queryReviews = canQuery(Review);
  const queryOpps = canQuery(Opportunity);
  if (!queryReviews && !queryOpps) {
    return { stat: { label: 'Open Opportunities', value: 0 }, recent: [] };
  }

  if (opts?.scope === 'all' || !userId) {
    const [reviewCount, openOppCount] = await Promise.all([
      queryReviews ? Review.countDocuments({ hidden: { $ne: true } }) : 0,
      queryOpps ? Opportunity.countDocuments({ hidden: { $ne: true }, deadline: { $gte: now } }) : 0,
    ]);
    return {
      stat: { label: 'Open Opportunities', value: openOppCount },
      reviewsCount: reviewCount,
      opportunitiesCount: openOppCount,
      recent: [],
    };
  }

  const [openOppCount, myReviewCount, mineReviews, mineOpps] = await Promise.all([
    queryOpps ? Opportunity.countDocuments({ hidden: { $ne: true }, deadline: { $gte: now } }) : 0,
    queryReviews ? Review.countDocuments({ authorId: userId }) : 0,
    queryReviews ? Review.find({ authorId: userId }).sort({ createdAt: -1 }).limit(3).lean() : [],
    queryOpps
      ? Opportunity.find({ postedById: userId, hidden: { $ne: true } }).sort({ createdAt: -1 }).limit(3).lean()
      : [],
  ]);

  const recent = [
    ...mineReviews.map((r) => ({
      text: `You reviewed ${r.entityName} (${r.rating}/5)`,
      url: `/reviews/${r._id}`,
      at: r.createdAt,
    })),
    ...mineOpps.map((o) => ({
      text: `Posted ${OPP_LABEL[o.type]?.toLowerCase() || 'opportunity'}: ${o.title} (${o.organization})`,
      url: `/opportunities/${o._id}`,
      at: o.createdAt,
    })),
  ]
    .sort((a, b) => new Date(b.at || 0) - new Date(a.at || 0))
    .slice(0, 3);

  return {
    stat: { label: 'Open Opportunities', value: openOppCount },
    reviewsCount: myReviewCount,
    opportunitiesCount: openOppCount,
    recent,
  };
}

const setHidden = (hidden) => async (id) => {
  if (!mongoose.isValidObjectId(id)) return false;
  for (const Model of [Review, Opportunity, AlumniProfile]) {
    if (!canQuery(Model)) continue;
    const res = await Model.updateOne({ _id: id }, { $set: { hidden } });
    if (res.matchedCount > 0) return true;
  }
  return false;
};

const moderationHooks = {
  targetTypes: ['review', 'reviews', 'opportunity', 'alumni'],
  hide: setHidden(true),
  restore: setHidden(false),
};

/** "Delete my data": remove the user's reviews and posted opportunities. */
async function deleteUserData(userId) {
  if (!userId) return;
  if (canQuery(Review)) await Review.deleteMany({ authorId: userId });
  if (canQuery(Opportunity)) await Opportunity.deleteMany({ postedById: userId });
  if (canQuery(AlumniProfile)) await AlumniProfile.deleteMany({ userId });
  if (canQuery(Mentorship)) await Mentorship.deleteMany({ $or: [{ mentorId: userId }, { studentId: userId }] });
  // Helpful votes the user cast are anonymous counts; take their votes back too.
  if (canQuery(Review))
    await Review.updateMany({ helpfulIds: userId }, { $pull: { helpfulIds: userId }, $inc: { helpfulCount: -1 } });
}

module.exports = { searchProvider, summaryProvider, moderationHooks, deleteUserData };
