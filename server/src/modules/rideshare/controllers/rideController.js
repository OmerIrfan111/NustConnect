const mongoose = require('mongoose');
const { HttpError } = require('../../../core/errors');
const Ride = require('../models/Ride');
const RideRequest = require('../models/RideRequest');
const { validateRide, validateSeatRequest, buildRideFilter } = require('../validation');
const { notifyUser } = require('../notifyHelper');

const isStaff = (user) => user && (user.role === 'moderator' || user.role === 'admin');
const LIVE = ['requested', 'accepted'];

async function findVisibleRide(id, user) {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(404, 'Ride not found');
  const ride = await Ride.findById(id);
  if (!ride || (ride.hidden && !isStaff(user))) throw new HttpError(404, 'Ride not found');
  return ride;
}

/** GET /rides: search + filters (WF-03), soonest first. */
async function listRides(req, res) {
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const filter = buildRideFilter(req.query, { staff: isStaff(req.user) });
  const [rows, total] = await Promise.all([
    Ride.find(filter).sort({ departAt: 1 }).limit(limit),
    Ride.countDocuments(filter),
  ]);
  res.json({ rides: rows.map((r) => r.toPublic()), total });
}

/** GET /rides/:id: ride details, plus the viewer's own request, or the request list when the viewer is the driver. */
async function getRide(req, res) {
  const ride = await findVisibleRide(req.params.id, req.user);
  const isDriver = ride.driverId === req.user.id;
  const body = { ride: ride.toPublic(), isDriver, myRequest: null, requests: [] };
  if (isDriver) {
    const requests = await RideRequest.find({ rideId: String(ride._id) }).sort({ createdAt: 1 });
    body.requests = requests.map((r) => r.toPublic());
  } else {
    const mine = await RideRequest.findOne({
      rideId: String(ride._id),
      passengerId: req.user.id,
      status: { $in: LIVE },
    });
    body.myRequest = mine ? mine.toPublic() : null;
  }
  res.json(body);
}

/** POST /rides: Post a Ride. The signed-in user is the driver. */
async function createRide(req, res) {
  const data = validateRide(req.body);
  const ride = await Ride.create({
    ...data,
    driverId: req.user.id,
    driverName: req.user.name,
    driverVerified: Boolean(req.user.verified),
    driverDepartment: req.user.department || '',
    driverBatch: req.user.batch || '',
  });
  res.status(201).json({ ride: ride.toPublic() });
}

/** POST /rides/:id/requests: request seats. Seats are reserved when the driver accepts (Phase 2). */
async function requestSeat(req, res) {
  const ride = await findVisibleRide(req.params.id, req.user);
  const data = validateSeatRequest(req.body, ride, req.user);

  const existing = await RideRequest.findOne({
    rideId: String(ride._id),
    passengerId: req.user.id,
    status: { $in: LIVE },
  });
  if (existing) throw new HttpError(409, 'You have already requested a seat on this ride');

  let request;
  try {
    request = await RideRequest.create({
      ...data,
      rideId: String(ride._id),
      passengerId: req.user.id,
      passengerName: req.user.name,
    });
  } catch (err) {
    if (err?.code === 11000) throw new HttpError(409, 'You have already requested a seat on this ride');
    throw err;
  }

  await notifyUser(ride.driverId, {
    type: 'rideshare',
    title: 'New seat request',
    body: `${req.user.name} asked for ${data.seats === 1 ? 'a seat' : `${data.seats} seats`}: ${ride.from} → ${ride.to}`,
    link: `/rides/${ride._id}`,
    important: true,
  });

  res.status(201).json({ request: request.toPublic(), ride: ride.toPublic() });
}

module.exports = { listRides, getRide, createRide, requestSeat };
