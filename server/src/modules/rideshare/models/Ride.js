const mongoose = require('mongoose');

const MAX_SEATS = 6;
const MAX_PRICE = 5000; // PKR per passenger

const rideSchema = new mongoose.Schema(
  {
    driverId: { type: String, required: true, index: true },
    driverName: { type: String, required: true, trim: true, maxlength: 80 },
    driverVerified: { type: Boolean, default: false },
    driverDepartment: { type: String, default: '', trim: true, maxlength: 60 },
    driverBatch: { type: String, default: '', trim: true, maxlength: 10 },
    from: { type: String, required: true, trim: true, maxlength: 80 },
    to: { type: String, required: true, trim: true, maxlength: 80 },
    departAt: { type: Date, required: true, index: true },
    seatsTotal: { type: Number, required: true, min: 1, max: MAX_SEATS },
    seatsAvailable: { type: Number, required: true, min: 0, max: MAX_SEATS },
    pricePerSeat: { type: Number, required: true, min: 0, max: MAX_PRICE },
    pickupPoint: { type: String, default: '', trim: true, maxlength: 120 },
    notes: { type: String, default: '', trim: true, maxlength: 500 },
    status: { type: String, enum: ['open', 'cancelled'], default: 'open', index: true },
    hidden: { type: Boolean, default: false, index: true }, // set by admin moderation
    isSample: { type: Boolean, default: false },
  },
  { collection: 'rideshare_rides', timestamps: true },
);

rideSchema.methods.toPublic = function toPublic() {
  return {
    id: String(this._id),
    from: this.from,
    to: this.to,
    departAt: this.departAt,
    seatsTotal: this.seatsTotal,
    seatsAvailable: this.seatsAvailable,
    full: this.seatsAvailable <= 0,
    pricePerSeat: this.pricePerSeat,
    pickupPoint: this.pickupPoint,
    notes: this.notes,
    status: this.status,
    isSample: Boolean(this.isSample),
    driver: {
      id: this.driverId,
      name: this.driverName,
      verified: Boolean(this.driverVerified),
      department: this.driverDepartment,
      batch: this.driverBatch,
    },
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.models.RideshareRide || mongoose.model('RideshareRide', rideSchema);
module.exports.MAX_SEATS = MAX_SEATS;
module.exports.MAX_PRICE = MAX_PRICE;
