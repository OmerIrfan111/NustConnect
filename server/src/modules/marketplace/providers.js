/** Registry members for marketplace (docs/CONTRACTS.md §3): search, summary, moderation, delete-my-data. */
const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');
const config = require('../../core/config');
const Item = require('./models/Item');

const canQuery = (Model) => !Model.db || Model.db.readyState === 1;
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const LABEL = 'Marketplace Listings';
const pkr = (n) => `PKR ${Number(n).toLocaleString('en-US')}`;

async function searchProvider(q, { limit = 10 } = {}) {
  const safe = escapeRegex(String(q || '').trim());
  if (!safe || !canQuery(Item)) return [];
  const re = { $regex: safe, $options: 'i' };
  const rows = await Item.find({
    hidden: { $ne: true },
    status: 'available',
    $or: [{ title: re }, { description: re }],
  })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();
  return rows.map((r) => ({
    id: String(r._id),
    title: r.title,
    snippet: `${pkr(r.price)} · ${r.condition}`,
    type: 'item',
    url: `/marketplace/${r._id}`,
  }));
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

const setHidden = (hidden) => async (id) => {
  if (!canQuery(Item) || !mongoose.isValidObjectId(id)) return false;
  const res = await Item.updateOne({ _id: id }, { $set: { hidden } });
  return res.matchedCount > 0;
};

const moderationHooks = {
  targetTypes: ['item', 'listing', 'marketplace'],
  hide: setHidden(true),
  restore: setHidden(false),
};

/** "Delete my data": remove the user's listings and photos, and their "contact seller" marks on others' items. */
async function deleteUserData(userId) {
  if (!userId || !canQuery(Item)) return;
  const mine = await Item.find({ sellerId: userId }, { photos: 1 }).lean();
  for (const p of mine.flatMap((r) => r.photos || [])) {
    if (p.startsWith('/uploads/marketplace/'))
      fs.promises.unlink(path.join(config.uploadDir, 'marketplace', path.basename(p))).catch(() => {});
  }
  await Item.deleteMany({ sellerId: userId });
  await Item.updateMany({ interestedIds: userId }, { $pull: { interestedIds: userId } });
}

module.exports = { searchProvider, summaryProvider, moderationHooks, deleteUserData };
