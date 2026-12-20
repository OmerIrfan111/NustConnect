const mongoose = require('mongoose');

const STATUSES = ['requested', 'accepted', 'declined', 'cancelled'];

/** A student's mentorship request to an alumnus. One live (requested / accepted) request per student per mentor. */
const mentorshipSchema = new mongoose.Schema(
  {
    profileId: { type: String, required: true, index: true },
    mentorId: { type: String, required: true, index: true },
    mentorName: { type: String, required: true, trim: true, maxlength: 80 },
    studentId: { type: String, required: true, index: true },
    studentName: { type: String, required: true, trim: true, maxlength: 80 },
    topic: { type: String, required: true, trim: true, maxlength: 120 },
    message: { type: String, default: '', trim: true, maxlength: 1000 },
    status: { type: String, enum: STATUSES, default: 'requested', index: true },
    respondedAt: { type: Date, default: null },
  },
  { collection: 'reviews_mentorship', timestamps: true },
);
mentorshipSchema.index(
  { profileId: 1, studentId: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ['requested', 'accepted'] } } },
);

mentorshipSchema.methods.toPublic = function toPublic() {
  return {
    id: String(this._id),
    profileId: this.profileId,
    mentorName: this.mentorName,
    studentName: this.studentName,
    topic: this.topic,
    message: this.message,
    status: this.status,
    respondedAt: this.respondedAt,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.models.ReviewsMentorship || mongoose.model('ReviewsMentorship', mentorshipSchema);
module.exports.STATUSES = STATUSES;
