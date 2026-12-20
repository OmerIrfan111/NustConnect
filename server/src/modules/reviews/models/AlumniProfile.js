const mongoose = require('mongoose');

/** Fields alumni pick from; free text is still searched. */
const FIELDS = ['software', 'data', 'electrical', 'mechanical', 'civil', 'business', 'research', 'design', 'other'];
const CONTACTS = ['in-app', 'email', 'linkedin'];

/**
 * Alumni directory entry (FR-12). An alumni user opts in by creating one; nothing comes from the auth module's user record.
 * `contactValue` (email or LinkedIn URL) is returned only to the alumnus and to students whose mentorship request they accepted.
 */
const profileSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    verified: { type: Boolean, default: false },
    headline: { type: String, required: true, trim: true, maxlength: 120 }, // "Software Engineer at Careem"
    company: { type: String, default: '', trim: true, maxlength: 80 },
    field: { type: String, enum: FIELDS, default: 'other', index: true },
    school: { type: String, default: '', trim: true, maxlength: 40 }, // SEECS, SMME…
    batch: { type: String, default: '', trim: true, maxlength: 10 },
    city: { type: String, default: '', trim: true, maxlength: 60 },
    skills: { type: [String], default: [] },
    bio: { type: String, default: '', trim: true, maxlength: 1000 },
    mentoring: { type: Boolean, default: true, index: true }, // open to mentorship requests
    contactPreference: { type: String, enum: CONTACTS, default: 'in-app' },
    contactValue: { type: String, default: '', trim: true, maxlength: 200, select: false },
    hidden: { type: Boolean, default: false, index: true },
    isSample: { type: Boolean, default: false },
  },
  { collection: 'reviews_alumni', timestamps: true },
);

profileSchema.methods.toPublic = function toPublic({ contact } = {}) {
  return {
    id: String(this._id),
    name: this.name,
    verified: Boolean(this.verified),
    headline: this.headline,
    company: this.company,
    field: this.field,
    school: this.school,
    batch: this.batch,
    city: this.city,
    skills: Array.isArray(this.skills) ? this.skills : [],
    bio: this.bio,
    mentoring: Boolean(this.mentoring),
    contactPreference: this.contactPreference || 'in-app',
    ...(contact !== undefined ? { contact } : {}),
    isSample: Boolean(this.isSample),
    hidden: Boolean(this.hidden),
  };
};

module.exports = mongoose.models.ReviewsAlumni || mongoose.model('ReviewsAlumni', profileSchema);
module.exports.FIELDS = FIELDS;
module.exports.CONTACTS = CONTACTS;
