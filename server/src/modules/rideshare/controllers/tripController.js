const mongoose = require('mongoose');
const { HttpError } = require('../../../core/errors');
const Trip = require('../models/Trip');
const Ride = require('../models/Ride');
const { validateTrip, canSeeTrip, validateRsvp, validateInvites, buildTripFilter } = require('../tripValidation');
const { notifyUser } = require('../notifyHelper');

const RSVP_TEXT = { going: 'is going to', maybe: 'might join', declined: 'cannot make it to' };

async function findVisibleTrip(id, user) {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(404, 'Trip not found');
  const trip = await Trip.findById(id);
  if (!canSeeTrip(trip, user)) throw new HttpError(404, 'Trip not found');
  return trip;
}

function requireOrganizer(trip, user) {
  if (trip.organizerId !== user.id) throw new HttpError(403, 'Only the organizer can change this trip');
}

/** A linked ride must exist and be visible (same module); a bill id is only checked for shape (campus owns bills). */
async function checkRideLink(rideId) {
  if (!rideId) return;
  const ride = await Ride.findById(rideId);
  if (!ride || ride.hidden) throw new HttpError(400, 'That ride does not exist', { rideId: 'That ride does not exist' });
}

/** Everyone on the trip except `exceptId` who has not declined. */
const audience = (trip, exceptId) =>
  [trip.organizerId, ...(trip.attendees || []).filter((a) => a.status !== 'declined').map((a) => a.userId)].filter(
    (id) => id && id !== exceptId,
  );

async function tell(ids, payload) {
  await Promise.all([...new Set(ids)].map((id) => notifyUser(id, { type: 'rideshare', ...payload })));
}

/** GET /trips?scope=upcoming|mine|past&q= */
async function listTrips(req, res) {
  const { filter, scope, sort } = buildTripFilter(req.query, req.user);
  const rows = await Trip.find(filter).sort(sort).limit(50);
  res.json({ scope, trips: rows.map((t) => t.toPublic(req.user.id)) });
}

/** POST /trips: the signed-in user organizes. */
async function createTrip(req, res) {
  const data = validateTrip(req.body);
  await checkRideLink(data.rideId);
  const trip = await Trip.create({
    ...data,
    organizerId: req.user.id,
    organizerName: req.user.name,
    organizerVerified: Boolean(req.user.verified),
  });
  res.status(201).json({ trip: trip.toPublic(req.user.id) });
}

async function getTrip(req, res) {
  const trip = await findVisibleTrip(req.params.id, req.user);
  res.json({ trip: trip.toPublic(req.user.id), isOrganizer: trip.organizerId === req.user.id });
}

/** PATCH /trips/:id: organizer edits; everyone on the trip is told. */
async function updateTrip(req, res) {
  const trip = await findVisibleTrip(req.params.id, req.user);
  requireOrganizer(trip, req.user);
  if (trip.status !== 'planned') throw new HttpError(409, 'A cancelled trip cannot be edited');
  const data = validateTrip(req.body, { existing: trip });
  await checkRideLink(data.rideId);
  const updated = await Trip.findByIdAndUpdate(trip._id, { $set: data }, { new: true });
  await tell(audience(trip, req.user.id), {
    title: 'Trip updated',
    body: `${trip.organizerName} changed the plan for “${data.title}”.`,
    link: `/trips/${trip._id}`,
    important: true,
  });
  res.json({ trip: updated.toPublic(req.user.id) });
}

/** POST /trips/:id/cancel */
async function cancelTrip(req, res) {
  const trip = await findVisibleTrip(req.params.id, req.user);
  requireOrganizer(trip, req.user);
  if (trip.status !== 'planned') throw new HttpError(409, 'This trip is already cancelled');
  const updated = await Trip.findByIdAndUpdate(trip._id, { $set: { status: 'cancelled' } }, { new: true });
  await tell(audience(trip, req.user.id), {
    title: 'Trip cancelled',
    body: `${trip.organizerName} cancelled “${trip.title}”.`,
    link: `/trips/${trip._id}`,
    important: true,
  });
  res.json({ trip: updated.toPublic(req.user.id) });
}

/** POST /trips/:id/invite { users: [{ id, name }] } (ids and names from the auth user lookup). */
async function inviteToTrip(req, res) {
  const trip = await findVisibleTrip(req.params.id, req.user);
  requireOrganizer(trip, req.user);
  if (trip.status !== 'planned' || new Date(trip.startAt) <= new Date()) throw new HttpError(409, 'This trip is closed');
  const invites = validateInvites(req.body, trip, Trip.MAX_ATTENDEES || 100);
  const updated = await Trip.findByIdAndUpdate(
    trip._id,
    { $push: { attendees: { $each: invites } } },
    { new: true },
  );
  await tell(
    invites.map((i) => i.userId),
    {
      title: 'You are invited to a trip',
      body: `${trip.organizerName} invited you to “${trip.title}” (${trip.destination}).`,
      link: `/trips/${trip._id}`,
      important: true,
    },
  );
  res.json({ trip: updated.toPublic(req.user.id), invited: invites.length });
}

/** POST /trips/:id/rsvp { status: going | maybe | declined } */
async function rsvpTrip(req, res) {
  const trip = await findVisibleTrip(req.params.id, req.user);
  const status = validateRsvp(req.body, trip, req.user);
  const now = new Date();
  const onTrip = (trip.attendees || []).some((a) => a.userId === req.user.id);
  let updated;
  if (onTrip) {
    updated = await Trip.findOneAndUpdate(
      { _id: trip._id, 'attendees.userId': req.user.id },
      { $set: { 'attendees.$.status': status, 'attendees.$.name': req.user.name, 'attendees.$.respondedAt': now } },
      { new: true },
    );
  } else {
    if ((trip.attendees || []).length >= (Trip.MAX_ATTENDEES || 100)) throw new HttpError(409, 'This trip is full');
    updated = await Trip.findOneAndUpdate(
      { _id: trip._id, 'attendees.userId': { $ne: req.user.id } },
      { $push: { attendees: { userId: req.user.id, name: req.user.name, status, respondedAt: now } } },
      { new: true },
    );
  }
  if (!updated) throw new HttpError(409, 'Your answer was just changed. Refresh and try again');
  await notifyUser(trip.organizerId, {
    type: 'rideshare',
    title: 'Trip RSVP',
    body: `${req.user.name} ${RSVP_TEXT[status]} “${trip.title}”.`,
    link: `/trips/${trip._id}`,
  });
  res.json({ trip: updated.toPublic(req.user.id) });
}

module.exports = { listTrips, createTrip, getTrip, updateTrip, cancelTrip, inviteToTrip, rsvpTrip };
