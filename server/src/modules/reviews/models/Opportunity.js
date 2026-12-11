const mongoose = require('mongoose');

const OPPORTUNITY_TYPES = ['internship', 'job', 'referral'];
const MAX_OPEN_PER_USER = 20;

const opportunitySchema = new mongoose.Schema(
  {
    type: { type: String, enum: OPPORTUNITY_TYPES, required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    organization: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, required: true, trim: true, maxlength: 2500 },
    location: { type: String, required: true, trim: true, maxlength: 120 },
    deadline: { type: Date, required: true, index: true },
    applyLink: { type: String, required: true, trim: true, maxlength: 400 },
    postedById: { type: String, required: true, index: true },
    postedByName: { type: String, required: true, trim: true, maxlength: 100 },
    postedByRole: { type: String, default: 'student' },
    postedByVerified: { type: Boolean, default: false },
    hidden: { type: Boolean, default: false, index: true },
    isSample: { type: Boolean, default: false },
  },
  { collection: 'reviews_opportunities', timestamps: true },
);

opportunitySchema.index({ type: 1, deadline: 1 });

opportunitySchema.methods.toPublic = function toPublic(viewerId, now = Date.now()) {
  const deadlineDate = new Date(this.deadline);
  const closed = deadlineDate.getTime() < now;
  return {
    id: String(this._id),
    type: this.type,
    title: this.title,
    organization: this.organization,
    description: this.description,
    location: this.location,
    deadline: deadlineDate.toISOString(),
    closed,
    status: closed ? 'closed' : 'open',
    applyLink: this.applyLink,
    postedByName: this.postedByName,
    postedBy: {
      name: this.postedByName,
      role: this.postedByRole || 'student',
      verified: Boolean(this.postedByVerified),
    },
    mine: Boolean(viewerId && this.postedById === viewerId),
    hidden: Boolean(this.hidden),
    isSample: Boolean(this.isSample),
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

module.exports = mongoose.models.ReviewsOpportunity || mongoose.model('ReviewsOpportunity', opportunitySchema);
module.exports.OPPORTUNITY_TYPES = OPPORTUNITY_TYPES;
module.exports.MAX_OPEN_PER_USER = MAX_OPEN_PER_USER;
