const mongoose = require('mongoose');

/** SkillSwap & Team Finder (FR-11): a skill someone offers, a skill someone needs, or a team looking for members. */
const KINDS = ['offer', 'request', 'team'];
const CONTACTS = ['in-app', 'email', 'phone'];
const STATUSES = ['open', 'closed'];
const MAX_SKILLS = 8;
const MAX_OPEN_POSTS = 20; // per person, so one account cannot flood the board

const skillPostSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: KINDS, required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, required: true, trim: true, maxlength: 1500 },
    skills: { type: [String], default: [], index: true }, // lower-case tags, at most MAX_SKILLS
    // How the owner would like to be reached. It is only a preference: nobody's email or phone is ever shown on the board.
    contactPreference: { type: String, enum: CONTACTS, default: 'in-app' },
    status: { type: String, enum: STATUSES, default: 'open', index: true },
    ownerId: { type: String, required: true, index: true },
    ownerName: { type: String, required: true, trim: true, maxlength: 80 },
    ownerVerified: { type: Boolean, default: false },
    // People who pressed "Get in touch", so the owner is notified once per person. Never sent to clients.
    interestedIds: { type: [String], default: [], select: false },
    hidden: { type: Boolean, default: false, index: true }, // set by admin moderation
    isSample: { type: Boolean, default: false },
  },
  { collection: 'marketplace_skillposts', timestamps: true },
);

skillPostSchema.methods.toPublic = function toPublic() {
  return {
    id: String(this._id),
    kind: this.kind,
    title: this.title,
    description: this.description,
    skills: Array.isArray(this.skills) ? this.skills : [],
    contactPreference: this.contactPreference,
    status: this.status,
    isSample: Boolean(this.isSample),
    owner: { id: this.ownerId, name: this.ownerName, verified: Boolean(this.ownerVerified) },
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

module.exports = mongoose.models.MarketplaceSkillPost || mongoose.model('MarketplaceSkillPost', skillPostSchema);
module.exports.KINDS = KINDS;
module.exports.CONTACTS = CONTACTS;
module.exports.STATUSES = STATUSES;
module.exports.MAX_SKILLS = MAX_SKILLS;
module.exports.MAX_OPEN_POSTS = MAX_OPEN_POSTS;
