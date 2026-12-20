const mongoose = require('mongoose');

/**
 * A student's review of an entity. The entity's type, name and department are copied in so the Review Hub can filter and
 * show reviews with one query. Privacy rule: authorId never leaves the server, and anonymous reviews never show a name.
 */
const reviewSchema = new mongoose.Schema(
  {
    entityId: { type: String, required: true, index: true },
    entityType: { type: String, required: true, index: true },
    entityName: { type: String, required: true, trim: true, maxlength: 100 },
    department: { type: String, default: '', trim: true, maxlength: 40, index: true },
    authorId: { type: String, required: true, index: true },
    authorName: { type: String, required: true, trim: true, maxlength: 80 },
    anonymous: { type: Boolean, default: true },
    rating: { type: Number, required: true, min: 1, max: 5, index: true },
    title: { type: String, required: true, trim: true, maxlength: 100 },
    body: { type: String, required: true, trim: true, maxlength: 2000 },
    // "Helpful" votes: who voted stays on the server (only the count and the viewer's own vote are returned).
    helpfulIds: { type: [String], default: [] },
    helpfulCount: { type: Number, default: 0, index: true },
    editedAt: { type: Date, default: null },
    hidden: { type: Boolean, default: false, index: true }, // set by admin moderation
    isSample: { type: Boolean, default: false },
  },
  { collection: 'reviews_reviews', timestamps: true },
);

// One review per student per entity (a second attempt is refused with 409).
reviewSchema.index({ entityId: 1, authorId: 1 }, { unique: true });

/** `viewerId` only decides `mine`; the author's id itself is never included. */
reviewSchema.methods.toPublic = function toPublic(viewerId) {
  return {
    id: String(this._id),
    entity: { id: this.entityId, type: this.entityType, name: this.entityName, department: this.department },
    author: this.anonymous
      ? { name: 'Anonymous Student', anonymous: true }
      : { name: this.authorName, anonymous: false },
    mine: Boolean(viewerId) && this.authorId === viewerId,
    rating: this.rating,
    title: this.title,
    body: this.body,
    helpfulCount: this.helpfulCount || 0,
    votedHelpful: Boolean(viewerId) && (this.helpfulIds || []).includes(viewerId),
    edited: Boolean(this.editedAt),
    isSample: Boolean(this.isSample),
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.models.ReviewsReview || mongoose.model('ReviewsReview', reviewSchema);
