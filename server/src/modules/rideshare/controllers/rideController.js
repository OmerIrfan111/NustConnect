const mongoose = require('mongoose');
const { HttpError } = require('../../../core/errors');
const Ride = require('../models/Ride');
const RideRequest = require('../models/RideRequest');
const {
  validateRide,
  validateRideUpdate,
  validateSeatRequest,
  planRequestAction,
  buildRideFilter,
} = require('../validation');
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
    // The live request if there is one, otherwise the latest (declined / cancelled) so the passenger sees what happened.
    const mine = await RideRequest.find({ rideId: String(ride._id), passengerId: req.user.id }).sort({ createdAt: -1 });
    const pick = mine.find((r) => LIVE.includes(r.status)) || mine[0];
    body.myRequest = pick ? pick.toPublic() : null;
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

const route = (ride) => `${ride.from} → ${ride.to}`;
const seatsText = (n) => (n === 1 ? 'a seat' : `${n} seats`);

async function liveRequests(rideId) {
  return RideRequest.find({ rideId: String(rideId), status: { $in: LIVE } }).sort({ createdAt: 1 });
}

/** Sum of seats promised to accepted passengers. */
async function acceptedSeatsOf(rideId) {
  const rows = await RideRequest.find({ rideId: String(rideId), status: 'accepted' }).sort({ createdAt: 1 });
  return rows.reduce((n, r) => n + r.seats, 0);
}

/** PATCH /requests/:requestId { action: accept | decline | cancel }: the seat-request lifecycle. */
async function updateRequest(req, res) {
  if (!mongoose.isValidObjectId(req.params.requestId)) throw new HttpError(404, 'Request not found');
  const request = await RideRequest.findById(req.params.requestId);
  if (!request) throw new HttpError(404, 'Request not found');
  const ride = await findVisibleRide(request.rideId, req.user);
  const action = String(req.body?.action || '');
  const plan = planRequestAction(action, request, ride, req.user);

  // Seats first, guarded so two accepts can never overbook the ride.
  if (plan.seatDelta < 0) {
    const took = await Ride.findOneAndUpdate(
      { _id: ride._id, status: 'open', seatsAvailable: { $gte: -plan.seatDelta } },
      { $inc: { seatsAvailable: plan.seatDelta } },
      { new: true },
    );
    if (!took) throw new HttpError(409, 'Not enough seats left on this ride');
  }
  // Then the request, guarded on its current status so a double click cannot apply twice.
  const updated = await RideRequest.findOneAndUpdate(
    { _id: request._id, status: request.status },
    { $set: { status: plan.status } },
    { new: true },
  );
  if (!updated) {
    if (plan.seatDelta < 0) await Ride.updateOne({ _id: ride._id }, { $inc: { seatsAvailable: -plan.seatDelta } });
    throw new HttpError(409, 'This request was just changed. Refresh and try again');
  }
  if (plan.seatDelta > 0) {
    await Ride.updateOne({ _id: ride._id }, { $inc: { seatsAvailable: plan.seatDelta } });
  }

  const link = `/rides/${ride._id}`;
  if (plan.status === 'accepted') {
    await notifyUser(request.passengerId, {
      type: 'rideshare',
      title: 'Seat request accepted',
      body: `${ride.driverName} accepted your request for ${seatsText(request.seats)}: ${route(ride)}`,
      link,
      important: true,
    });
  } else if (plan.status === 'declined') {
    await notifyUser(request.passengerId, {
      type: 'rideshare',
      title: 'Seat request declined',
      body: `${ride.driverName} could not take your request: ${route(ride)}`,
      link,
      important: true,
    });
  } else {
    await notifyUser(ride.driverId, {
      type: 'rideshare',
      title: 'Seat request cancelled',
      body: `${request.passengerName} cancelled ${seatsText(request.seats)}: ${route(ride)}`,
      link,
    });
  }
  const fresh = await Ride.findById(ride._id);
  res.json({ request: updated.toPublic(), ride: (fresh || ride).toPublic() });
}

/** PATCH /rides/:id: the driver edits an upcoming ride. Passengers with a live request are told. */
async function updateRide(req, res) {
  const ride = await findVisibleRide(req.params.id, req.user);
  if (ride.driverId !== req.user.id) throw new HttpError(403, 'Only the driver can edit this ride');
  const changes = validateRideUpdate(req.body, ride, await acceptedSeatsOf(ride._id));
  const updated = await Ride.findOneAndUpdate({ _id: ride._id, status: 'open' }, { $set: changes }, { new: true });
  if (!updated) throw new HttpError(409, 'This ride can no longer be edited');
  const passengers = await liveRequests(ride._id);
  await Promise.all(
    passengers.map((r) =>
      notifyUser(r.passengerId, {
        type: 'rideshare',
        title: 'Ride updated',
        body: `The driver changed the details of ${route(updated)}. Check the time and pickup point.`,
        link: `/rides/${ride._id}`,
        important: true,
      }),
    ),
  );
  res.json({ ride: updated.toPublic() });
}

/** POST /rides/:id/cancel: the driver (or an admin) cancels; live requests are cancelled and passengers told. */
async function cancelRide(req, res) {
  const ride = await findVisibleRide(req.params.id, req.user);
  if (ride.driverId !== req.user.id && req.user.role !== 'admin')
    throw new HttpError(403, 'Only the driver can cancel this ride');
  if (ride.status !== 'open') throw new HttpError(409, 'This ride is already cancelled');
  const passengers = await liveRequests(ride._id);
  await Ride.updateOne({ _id: ride._id }, { $set: { status: 'cancelled' } });
  await RideRequest.updateMany(
    { rideId: String(ride._id), status: { $in: LIVE } },
    { $set: { status: 'cancelled' } },
  );
  await Promise.all(
    passengers.map((r) =>
      notifyUser(r.passengerId, {
        type: 'rideshare',
        title: 'Ride cancelled',
        body: `The driver cancelled ${route(ride)}. Your request was cancelled too.`,
        link: `/rides/${ride._id}`,
        important: true,
      }),
    ),
  );
  const fresh = await Ride.findById(ride._id);
  res.json({ ride: (fresh || ride).toPublic() });
}

/** GET /mine: "My rides" (rides I drive, with pending counts) and "My requests" (with the ride). */
async function myRides(req, res) {
  const driving = await Ride.find({ driverId: req.user.id }).sort({ departAt: -1 }).limit(50);
  const drivingIds = driving.map((r) => String(r._id));
  const onMine = drivingIds.length
    ? await RideRequest.find({ rideId: { $in: drivingIds }, status: 'requested' }).sort({ createdAt: 1 })
    : [];
  const pending = new Map();
  for (const r of onMine) pending.set(r.rideId, (pending.get(r.rideId) || 0) + 1);

  const mine = await RideRequest.find({ passengerId: req.user.id }).sort({ createdAt: -1 });
  const rideIds = [...new Set(mine.map((r) => r.rideId))].filter((id) => mongoose.isValidObjectId(id));
  const rides = rideIds.length ? await Ride.find({ _id: { $in: rideIds } }).sort({ departAt: -1 }).limit(100) : [];
  const byId = new Map(rides.map((r) => [String(r._id), r]));

  res.json({
    driving: driving.map((r) => ({ ...r.toPublic(), pendingRequests: pending.get(String(r._id)) || 0 })),
    requests: mine
      .slice(0, 50)
      .map((r) => {
        const ride = byId.get(r.rideId);
        return ride && (!ride.hidden || isStaff(req.user)) ? { request: r.toPublic(), ride: ride.toPublic() } : null;
      })
      .filter(Boolean),
  });
}

module.exports = { listRides, getRide, createRide, requestSeat, updateRequest, updateRide, cancelRide, myRides };
