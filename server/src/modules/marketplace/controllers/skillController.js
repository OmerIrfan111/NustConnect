/** SkillSwap & Team Finder endpoints (FR-11). Mounted under /api/marketplace/skills by ../index.js. */
const mongoose = require('mongoose');
const { HttpError } = require('../../../core/errors');
const SkillPost = require('../models/SkillPost');
const { validateSkillPost, buildSkillQuery } = require('../validation');
const { notifyUser } = require('../notifyHelper');

const isStaff = (user) => user && (user.role === 'moderator' || user.role === 'admin');
const isOwner = (post, user) => post.ownerId === user.id;
const KIND_LABEL = { offer: 'offer', request: 'request', team: 'team' };
const TOP_SKILLS = 12;

/** A hidden (moderated) post is a 404 for students and still visible to staff. */
async function findVisible(id, user, { withInterest = false } = {}) {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(404, 'Post not found');
  const query = SkillPost.findById(id);
  const post = withInterest ? await query.select('+interestedIds') : await query;
  if (!post || (post.hidden && !isStaff(user))) throw new HttpError(404, 'Post not found');
  return post;
}

/**
 * GET /skills?kind=&skill=&q=&status=&mine=: the board.
 * `topSkills` feeds the filter chips: the most used tags among open posts of the chosen kind, so the chips do not vanish
 * when a skill or a search word is applied.
 */
async function listPosts(req, res) {
  const limit = Math.min(60, Math.max(1, Number(req.query.limit) || 24));
  const staff = isStaff(req.user);
  const { filter, sort } = buildSkillQuery(req.query, { staff, userId: req.user.id });

  const tagScope = { status: 'open' };
  if (!staff) tagScope.hidden = { $ne: true };
  if (filter.kind) tagScope.kind = filter.kind;

  const [rows, total, tags] = await Promise.all([
    SkillPost.find(filter).sort(sort).limit(limit),
    SkillPost.countDocuments(filter),
    SkillPost.aggregate([
      { $match: tagScope },
      { $unwind: '$skills' },
      { $group: { _id: '$skills', count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
      { $limit: TOP_SKILLS },
    ]),
  ]);
  res.json({
    posts: rows.map((r) => r.toPublic()),
    total,
    topSkills: tags.map((t) => ({ skill: t._id, count: t.count })),
  });
}

async function getPost(req, res) {
  const post = await findVisible(req.params.id, req.user, { withInterest: true });
  const owner = isOwner(post, req.user);
  res.json({
    post: post.toPublic(),
    isOwner: owner,
    contacted: (post.interestedIds || []).includes(req.user.id),
    interestCount: owner ? (post.interestedIds || []).length : undefined,
  });
}

/** POST /skills: the signed-in user becomes the owner; the owner, hidden and sample flags can never come from the request. */
async function createPost(req, res) {
  const data = validateSkillPost(req.body);
  const open = await SkillPost.countDocuments({ ownerId: req.user.id, status: 'open' });
  if (open >= SkillPost.MAX_OPEN_POSTS) {
    throw new HttpError(409, `You already have ${SkillPost.MAX_OPEN_POSTS} open posts. Close one before adding another.`);
  }
  const post = await SkillPost.create({
    ...data,
    ownerId: req.user.id,
    ownerName: req.user.name,
    ownerVerified: Boolean(req.user.verified),
  });
  res.status(201).json({ post: post.toPublic() });
}

/** PATCH /skills/:id: the owner edits, closes or reopens the post. Nobody else can, moderators included (they hide instead). */
async function updatePost(req, res) {
  const post = await findVisible(req.params.id, req.user);
  if (!isOwner(post, req.user)) throw new HttpError(403, 'Only the person who posted this can change it');
  const data = validateSkillPost(req.body, { partial: true });
  const updated = await SkillPost.findByIdAndUpdate(post._id, { $set: data }, { returnDocument: 'after', runValidators: true });
  res.json({ post: updated.toPublic() });
}

/** DELETE /skills/:id: the owner or an admin. */
async function deletePost(req, res) {
  const post = await findVisible(req.params.id, req.user);
  if (!isOwner(post, req.user) && req.user.role !== 'admin') {
    throw new HttpError(403, 'Only the person who posted this can delete it');
  }
  await SkillPost.deleteOne({ _id: post._id });
  res.status(204).end();
}

/** POST /skills/:id/interest: "Get in touch". Notifies the owner once per person (there is no chat yet). */
async function contactOwner(req, res) {
  const post = await findVisible(req.params.id, req.user, { withInterest: true });
  if (isOwner(post, req.user)) throw new HttpError(409, 'This is your own post');
  if (post.status !== 'open') throw new HttpError(409, 'This post is closed');

  const added = await SkillPost.updateOne(
    { _id: post._id, interestedIds: { $ne: req.user.id } },
    { $addToSet: { interestedIds: req.user.id } },
  );
  const first = added.modifiedCount > 0;
  if (first) {
    await notifyUser(post.ownerId, {
      type: 'marketplace',
      title: 'Someone wants to connect on SkillSwap',
      body: `${req.user.name} is interested in your ${KIND_LABEL[post.kind] || 'post'} "${post.title}".`,
      link: `/skillswap/${post._id}`,
      important: true,
    });
  }
  res.json({ contacted: true, alreadyContacted: !first });
}

module.exports = { listPosts, getPost, createPost, updatePost, deletePost, contactOwner };
