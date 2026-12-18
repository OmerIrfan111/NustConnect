const mongoose = require('mongoose');

/** Trips & Meetups (FR-9). An event with an organizer, invitees / attendees, and optional links to a ride and a bill. */
const VISIBILITY = ['open', 'invite']; // open: any student can see and join; invite: only the organizer and invitees
const RSVP = ['invited', 'going', 'maybe', 'declined'];
const STATUSES = ['planned', 'cancelled'];
const MAX_ATTENDEES = 100;

const attendeeSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    status: { type: String, enum: RSVP, default: 'invited' },
    respondedAt: { type: Date, default: null },
  },
  { _id: false },
);

const tripSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, default: '', trim: true, maxlength: 1500 },
    destination: { type: String, required: true, trim: true, maxlength: 120 },
    meetingPoint: { type: String, default: '', trim: true, maxlength: 120 },
    startAt: { type: Date, required: true, index: true },
    endAt: { type: Date, default: null },
    visibility: { type: String, enum: VISIBILITY, default: 'open', index: true },
    status: { type: String, enum: STATUSES, default: 'planned', index: true },
    organizerId: { type: String, required: true, index: true },
    organizerName: { type: String, required: true, trim: true, maxlength: 80 },
    organizerVerified: { type: Boolean, default: false },
    attendees: { type: [attendeeSchema], default: [] },
    // Cross-module links by id only (docs/CONTRACTS.md §8): /rides/:rideId and /bills/:billId.
    rideId: { type: String, default: '' },
    billId: { type: String, default: '' },
    hidden: { type: Boolean, default: false, index: true },
    isSample: { type: Boolean, default: false },
  },
  { collection: 'rideshare_trips', timestamps: true },
);

tripSchema.index({ 'attendees.userId': 1 });

const countBy = (list, status) => list.filter((a) => a.status === status).length;

/** `viewerId` decides whether the attendee list is included (only for people on the trip). */
tripSchema.methods.toPublic = function toPublic(viewerId) {
  const attendees = Array.isArray(this.attendees) ? this.attendees : [];
  const me = attendees.find((a) => a.userId === viewerId);
  const isOrganizer = this.organizerId === viewerId;
  const onTrip = isOrganizer || Boolean(me);
  return {
    id: String(this._id),
    title: this.title,
    description: this.description,
    destination: this.destination,
    meetingPoint: this.meetingPoint,
    startAt: this.startAt,
    endAt: this.endAt,
    visibility: this.visibility,
    status: this.status,
    organizer: { id: this.organizerId, name: this.organizerName, verified: Boolean(this.organizerVerified) },
    counts: {
      going: countBy(attendees, 'going') + 1, // the organizer always goes
      maybe: countBy(attendees, 'maybe'),
      invited: countBy(attendees, 'invited'),
      declined: countBy(attendees, 'declined'),
    },
    // Open trips show who is going to everyone; invite-only trips show the list only to people on the trip.
    attendees:
      onTrip || this.visibility === 'open'
        ? attendees
            .filter((a) => onTrip || a.status === 'going' || a.status === 'maybe')
            .map((a) => ({ userId: a.userId, name: a.name, status: a.status }))
        : [],
    myStatus: isOrganizer ? 'organizer' : me ? me.status : null,
    rideId: this.rideId || '',
    billId: this.billId || '',
    isSample: Boolean(this.isSample),
    hidden: Boolean(this.hidden),
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.models.RideshareTrip || mongoose.model('RideshareTrip', tripSchema);
module.exports.VISIBILITY = VISIBILITY;
module.exports.RSVP = RSVP;
module.exports.STATUSES = STATUSES;
module.exports.MAX_ATTENDEES = MAX_ATTENDEES;
