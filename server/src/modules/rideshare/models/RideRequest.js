const mongoose = require('mongoose');

/** Phase 1 creates `requested`; accepting / declining / cancelling is Phase 2 (docs/modules/rideshare/README.md). */
const STATUSES = ['requested', 'accepted', 'declined', 'cancelled'];

const requestSchema = new mongoose.Schema(
  {
    rideId: { type: String, required: true, index: true },
    passengerId: { type: String, required: true, index: true },
    passengerName: { type: String, required: true, trim: true, maxlength: 80 },
    seats: { type: Number, required: true, min: 1, max: 6 },
    message: { type: String, default: '', trim: true, maxlength: 300 },
    status: { type: String, enum: STATUSES, default: 'requested', index: true },
  },
  { collection: 'rideshare_requests', timestamps: true },
);

// One live request per passenger per ride (a cancelled or declined one does not block a new request).
requestSchema.index(
  { rideId: 1, passengerId: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ['requested', 'accepted'] } } },
);

requestSchema.methods.toPublic = function toPublic() {
  return {
    id: String(this._id),
    rideId: this.rideId,
    passengerId: this.passengerId,
    passengerName: this.passengerName,
    seats: this.seats,
    message: this.message,
    status: this.status,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.models.RideshareRequest || mongoose.model('RideshareRequest', requestSchema);
module.exports.STATUSES = STATUSES;
