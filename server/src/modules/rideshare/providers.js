/** Registry members for rideshare (docs/CONTRACTS.md §3): search, summary, moderation, delete-my-data. */
const mongoose = require('mongoose');
const Ride = require('./models/Ride');
const RideRequest = require('./models/RideRequest');
const Trip = require('./models/Trip');

/** True when `Model` is an in-memory test mock (no `.db`) or connected to MongoDB. */
const canQuery = (Model) => !Model.db || Model.db.readyState === 1;
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const upcoming = () => ({ status: 'open', hidden: { $ne: true }, departAt: { $gt: new Date() } });
const route = (r) => `${r.from} → ${r.to}`;

async function searchProvider(q, { limit = 10 } = {}) {
  const safe = escapeRegex(String(q || '').trim());
  if (!safe || !canQuery(Ride)) return [];
  const re = { $regex: safe, $options: 'i' };
  const rows = await Ride.find({ ...upcoming(), $or: [{ from: re }, { to: re }, { pickupPoint: re }] })
    .sort({ departAt: 1 })
    .limit(limit)
    .lean();
  const rides = rows.map((r) => ({
    id: String(r._id),
    title: route(r),
    snippet: `PKR ${r.pricePerSeat} per passenger · ${r.seatsAvailable > 0 ? `${r.seatsAvailable} seats` : 'Full'}`,
    type: 'ride',
    url: `/rides/${r._id}`,
  }));
  // Open, upcoming trips only: invite-only trips never appear in search.
  const trips = canQuery(Trip)
    ? await Trip.find({
        status: 'planned',
        visibility: 'open',
        hidden: { $ne: true },
        startAt: { $gt: new Date() },
        $or: [{ title: re }, { destination: re }, { description: re }],
      })
        .sort({ startAt: 1 })
        .limit(limit)
        .lean()
    : [];
  return [
    ...rides,
    ...trips.map((t) => ({
      id: String(t._id),
      title: t.title,
      snippet: `${t.destination} · ${new Date(t.startAt).toLocaleDateString('en-GB', { timeZone: 'Asia/Karachi', day: 'numeric', month: 'short' })}`,
      type: 'trip',
      url: `/trips/${t._id}`,
    })),
  ].slice(0, limit);
}

/** Dashboard card "Active Rides": upcoming rides the user drives or has a live request on. */
const upcomingTrips = () => ({ status: 'planned', hidden: { $ne: true }, startAt: { $gt: new Date() } });

async function summaryProvider(userId, opts = {}) {
  const label = 'Active Rides';
  const events = 'Upcoming Events';
  if (!canQuery(Ride)) return { stat: { label, value: 0 }, recent: [] };
  if (opts?.scope === 'all' || !userId)
    return {
      stat: { label, value: await Ride.countDocuments(upcoming()) },
      stats: canQuery(Trip) ? [{ label: events, value: await Trip.countDocuments(upcomingTrips()) }] : [],
      recent: [],
    };

  const requests = await RideRequest.find({ passengerId: userId, status: { $in: ['requested', 'accepted'] } }).lean();
  const ids = requests.map((r) => r.rideId).filter((id) => mongoose.isValidObjectId(id));
  const rides = await Ride.find({ ...upcoming(), $or: [{ driverId: userId }, { _id: { $in: ids } }] })
    .sort({ departAt: 1 })
    .lean();
  const recent = [
    ...requests.map((r) => {
      const ride = rides.find((x) => String(x._id) === r.rideId);
      return ride && { text: `You requested a seat: ${route(ride)}`, url: `/rides/${ride._id}`, at: r.createdAt };
    }),
    ...rides
      .filter((r) => r.driverId === userId)
      .map((r) => ({ text: `You posted a ride: ${route(r)}`, url: `/rides/${r._id}`, at: r.createdAt })),
  ]
    .filter(Boolean)
    .slice(0, 3);

  // "Upcoming Events": trips I organize or have not declined.
  const myTrips = canQuery(Trip)
    ? await Trip.find({
        ...upcomingTrips(),
        $or: [{ organizerId: userId }, { attendees: { $elemMatch: { userId, status: { $ne: 'declined' } } } }],
      })
        .sort({ startAt: 1 })
        .lean()
    : [];
  for (const t of myTrips.slice(0, 2)) {
    const verb = t.organizerId === userId ? 'You are organizing' : 'You are invited to';
    recent.push({ text: `${verb}: ${t.title}`, url: `/trips/${t._id}`, at: t.createdAt });
  }
  return { stat: { label, value: rides.length }, stats: [{ label: events, value: myTrips.length }], recent };
}

/** Hides or restores a ride, or a trip with the same id (reports use targetType ride or trip). */
const setHidden = (hidden) => async (id) => {
  if (!canQuery(Ride) || !mongoose.isValidObjectId(id)) return false;
  const res = await Ride.updateOne({ _id: id }, { $set: { hidden } });
  if (res.matchedCount > 0) return true;
  if (!canQuery(Trip)) return false;
  const t = await Trip.updateOne({ _id: id }, { $set: { hidden } });
  return t.matchedCount > 0;
};

const moderationHooks = {
  targetTypes: ['ride', 'rideshare', 'trip'],
  hide: setHidden(true),
  restore: setHidden(false),
};

/** "Delete my data": the user's rides (and requests on them), their seat requests, trips they organize, and RSVPs. */
async function deleteUserData(userId) {
  if (!userId || !canQuery(Ride)) return;
  const mine = await Ride.find({ driverId: userId }, { _id: 1 }).lean();
  await RideRequest.deleteMany({ $or: [{ passengerId: userId }, { rideId: { $in: mine.map((r) => String(r._id)) } }] });
  await Ride.deleteMany({ driverId: userId });
  if (canQuery(Trip)) {
    await Trip.deleteMany({ organizerId: userId });
    await Trip.updateMany({ 'attendees.userId': userId }, { $pull: { attendees: { userId } } });
  }
}

module.exports = { searchProvider, summaryProvider, moderationHooks, deleteUserData };
