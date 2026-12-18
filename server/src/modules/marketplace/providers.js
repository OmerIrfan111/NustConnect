/** Registry members for marketplace (docs/CONTRACTS.md §3): search, summary, moderation, delete-my-data. */
const mongoose = require('mongoose');
const { removeUpload } = require('../../core/storage');
const Item = require('./models/Item');
const SkillPost = require('./models/SkillPost');
const { buildItemQuery } = require('./validation');

const canQuery = (Model) => !Model.db || Model.db.readyState === 1;
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const LABEL = 'Marketplace Listings';
const pkr = (n) => `PKR ${Number(n).toLocaleString('en-US')}`;

const KIND_LABEL = { offer: 'Offer', request: 'Request', team: 'Team Finder' };

/** Items for sale, then SkillSwap posts (type "skill"). Open, visible posts only. */
async function searchProvider(q, { limit = 10 } = {}) {
  const safe = escapeRegex(String(q || '').trim());
  if (!safe) return [];
  const re = { $regex: safe, $options: 'i' };

  const items = canQuery(Item)
    ? await Item.find(buildItemQuery({ q }).filter) // same rules as the list: visible, available, not auto-archived
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean()
    : [];
  const posts = canQuery(SkillPost)
    ? await SkillPost.find({ hidden: { $ne: true }, status: 'open', $or: [{ title: re }, { description: re }, { skills: re }] })
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean()
    : [];

  return [
    ...items.map((r) => ({
      id: String(r._id),
      title: r.title,
      snippet: `${pkr(r.price)} · ${r.condition}`,
      type: 'item',
      url: `/marketplace/${r._id}`,
    })),
    ...posts.map((r) => ({
      id: String(r._id),
      title: r.title,
      snippet: `${KIND_LABEL[r.kind] || 'Post'} · ${(r.skills || []).slice(0, 3).join(', ')}`,
      type: 'skill',
      url: `/skillswap/${r._id}`,
    })),
  ].slice(0, limit);
}

/** Dashboard card "Marketplace Listings": the user's items still for sale. */
async function summaryProvider(userId, opts = {}) {
  if (!canQuery(Item)) return { stat: { label: LABEL, value: 0 }, recent: [] };
  const visible = { hidden: { $ne: true }, status: 'available' };
  if (opts?.scope === 'all' || !userId)
    return { stat: { label: LABEL, value: await Item.countDocuments(visible) }, recent: [] };
  const [count, mine] = await Promise.all([
    Item.countDocuments({ ...visible, sellerId: userId }),
    Item.find({ sellerId: userId, hidden: { $ne: true } })
      .sort({ createdAt: -1 })
      .limit(3)
      .lean(),
  ]);
  return {
    stat: { label: LABEL, value: count },
    recent: mine.map((r) => ({
      text: r.status === 'sold' ? `Sold: ${r.title}` : `New listing: ${r.title}, ${pkr(r.price)}`,
      url: `/marketplace/${r._id}`,
      at: r.createdAt,
    })),
  };
}

/** A report only carries an id, and ids are unique across collections, so try the items, then the SkillSwap posts. */
const setHidden = (hidden) => async (id) => {
  if (!mongoose.isValidObjectId(id)) return false;
  for (const Model of [Item, SkillPost]) {
    if (!canQuery(Model)) continue;
    const res = await Model.updateOne({ _id: id }, { $set: { hidden } });
    if (res.matchedCount > 0) return true;
  }
  return false;
};

const moderationHooks = {
  targetTypes: ['item', 'listing', 'marketplace', 'skillpost', 'skill'],
  hide: setHidden(true),
  restore: setHidden(false),
};

/** "Delete my data": remove the user's listings, photos and SkillSwap posts, and their "contact" marks on other people's posts. */
async function deleteUserData(userId) {
  if (!userId) return;
  if (canQuery(Item)) {
    const mine = await Item.find({ sellerId: userId }, { photos: 1 }).lean();
    mine.flatMap((r) => r.photos || []).forEach((p) => removeUpload(p));
    await Item.deleteMany({ sellerId: userId });
    await Item.updateMany({ interestedIds: userId }, { $pull: { interestedIds: userId } });
  }
  if (canQuery(SkillPost)) {
    await SkillPost.deleteMany({ ownerId: userId });
    await SkillPost.updateMany({ interestedIds: userId }, { $pull: { interestedIds: userId } });
  }
}

module.exports = { searchProvider, summaryProvider, moderationHooks, deleteUserData };
