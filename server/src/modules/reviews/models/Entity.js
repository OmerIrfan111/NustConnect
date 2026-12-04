const mongoose = require('mongoose');

/** WF-05 tabs. */
const TYPES = ['teacher', 'cafe', 'hostel', 'mess', 'school'];

/** Something that can be reviewed. Managed by admins / the seed; students pick from this list when writing a review. */
const entitySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    type: { type: String, enum: TYPES, required: true, index: true },
    department: { type: String, default: '', trim: true, maxlength: 40 }, // school (SEECS, SMME…) where it applies
    description: { type: String, default: '', trim: true, maxlength: 300 },
    isSample: { type: Boolean, default: false },
  },
  { collection: 'reviews_entities', timestamps: true },
);
entitySchema.index({ type: 1, name: 1 }, { unique: true });

entitySchema.methods.toPublic = function toPublic(stats = {}) {
  return {
    id: String(this._id),
    name: this.name,
    type: this.type,
    department: this.department,
    description: this.description,
    isSample: Boolean(this.isSample),
    avgRating: stats.avgRating ?? null,
    reviewCount: stats.reviewCount ?? 0,
  };
};

module.exports = mongoose.models.ReviewsEntity || mongoose.model('ReviewsEntity', entitySchema);
module.exports.TYPES = TYPES;
