/** Opportunities board endpoints (FR-5). Mounted under /api/reviews/opportunities by ../index.js. */
const mongoose = require('mongoose');
const { HttpError } = require('../../../core/errors');
const Opportunity = require('../models/Opportunity');
const { validateOpportunity, buildOpportunityFilter } = require('../validation');

const isStaff = (user) => Boolean(user && (user.role === 'moderator' || user.role === 'admin'));
const canManage = (opp, user) => Boolean(user && (opp.postedById === user.id || isStaff(user)));

async function findVisible(id, user) {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(404, 'Opportunity not found');
  const opp = await Opportunity.findById(id);
  if (!opp || (opp.hidden && !isStaff(user))) throw new HttpError(404, 'Opportunity not found');
  return opp;
}

/**
 * GET /opportunities?type=&q=&open=&mine=
 * Open items come first ordered by soonest deadline, followed by past-deadline (closed) items newest first.
 */
async function listOpportunities(req, res) {
  const limit = Math.min(60, Math.max(1, Number(req.query.limit) || 30));
  const now = new Date();
  const filter = buildOpportunityFilter(req.query, {
    staff: isStaff(req.user),
    userId: req.user.id,
    now,
  });

  const [rows, total] = await Promise.all([
    Opportunity.find(filter).sort({ deadline: 1, createdAt: -1 }).limit(limit),
    Opportunity.countDocuments(filter),
  ]);

  const nowMs = now.getTime();
  const mapped = rows.map((r) => r.toPublic(req.user.id, nowMs));
  mapped.sort((a, b) => {
    if (a.closed !== b.closed) return a.closed ? 1 : -1;
    const da = new Date(a.deadline).getTime();
    const db = new Date(b.deadline).getTime();
    return a.closed ? db - da : da - db;
  });

  res.json({ opportunities: mapped, total });
}

/** GET /opportunities/:id */
async function getOpportunity(req, res) {
  const opp = await findVisible(req.params.id, req.user);
  res.json({
    opportunity: opp.toPublic(req.user.id),
    canManage: canManage(opp, req.user),
  });
}

/** POST /opportunities: any signed-in verified user can post; identity fields come strictly from req.user. */
async function createOpportunity(req, res) {
  const data = validateOpportunity(req.body);
  if (!isStaff(req.user)) {
    const activeCount = await Opportunity.countDocuments({
      postedById: req.user.id,
      deadline: { $gte: new Date() },
    });
    if (activeCount >= Opportunity.MAX_OPEN_PER_USER) {
      throw new HttpError(
        409,
        `You already have ${Opportunity.MAX_OPEN_PER_USER} active opportunities. Remove one before posting another.`,
      );
    }
  }

  const opp = await Opportunity.create({
    ...data,
    postedById: req.user.id,
    postedByName: req.user.name,
    postedByRole: req.user.role,
    postedByVerified: Boolean(req.user.verified),
  });
  res.status(201).json({ opportunity: opp.toPublic(req.user.id), canManage: true });
}

/** PATCH /opportunities/:id: poster or staff only (403 otherwise). */
async function updateOpportunity(req, res) {
  const opp = await findVisible(req.params.id, req.user);
  if (!canManage(opp, req.user)) {
    throw new HttpError(403, 'Only the poster or staff can edit this opportunity');
  }
  const patch = validateOpportunity(req.body, { partial: true });
  const updated = await Opportunity.findByIdAndUpdate(
    opp._id,
    { $set: patch },
    { returnDocument: 'after', runValidators: true },
  );
  res.json({ opportunity: updated.toPublic(req.user.id), canManage: true });
}

/** DELETE /opportunities/:id: poster or staff only (403 otherwise). */
async function deleteOpportunity(req, res) {
  const opp = await findVisible(req.params.id, req.user);
  if (!canManage(opp, req.user)) {
    throw new HttpError(403, 'Only the poster or staff can delete this opportunity');
  }
  await Opportunity.deleteOne({ _id: opp._id });
  res.status(204).end();
}

module.exports = {
  listOpportunities,
  getOpportunity,
  createOpportunity,
  updateOpportunity,
  deleteOpportunity,
};
