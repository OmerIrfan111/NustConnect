/** Registry members for rideshare (docs/CONTRACTS.md §3): search, summary, moderation, delete-my-data. */
const mongoose = require('mongoose');
const Ride = require('./models/Ride');
const RideRequest = require('./models/RideRequest');

/** True when `Model` is an in-memory test mock (no `.db`) or connected to MongoDB. */
const canQuery = (Model) => !Model.db || Model.db.readyState === 1;
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const upcoming = () => ({ status: 'open', hidden: { $ne: true }, departAt: { $gt: new Date() } });
const route = (r) => `${r.from} → ${r.to}`;

async function searchProvider(q, { limit = 10 } = {}) {
  const safe = escapeRegex(String(q || '').trim());
  if (!safe || !canQuery(Ride)) return [];
  const rows = await Ride.find({
    ...upcoming(),
    $or: [
      { from: { $regex: safe, $options: 'i' } },
      { to: { $regex: safe, $options: 'i' } },
      { pickupPoint: { $regex: safe, $options: 'i' } },
    ],
  })
    .sort({ departAt: 1 })
    .limit(limit)
    .lean();
  return rows.map((r) => ({
    id: String(r._id),
    title: route(r),
    snippet: `PKR ${r.pricePerSeat} per passenger · ${r.seatsAvailable > 0 ? `${r.seatsAvailable} seats` : 'Full'}`,
    type: 'ride',
    url: `/rides/${r._id}`,
  }));
}

/** Dashboard card "Active Rides": upcoming rides the user drives or has a live request on. */
async function summaryProvider(userId, opts = {}) {
  const label = 'Active Rides';
  if (!canQuery(Ride)) return { stat: { label, value: 0 }, recent: [] };
  if (opts?.scope === 'all' || !userId)
    return { stat: { label, value: await Ride.countDocuments(upcoming()) }, recent: [] };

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
  return { stat: { label, value: rides.length }, recent };
}

const setHidden = (hidden) => async (id) => {
  if (!canQuery(Ride) || !mongoose.isValidObjectId(id)) return false;
  const res = await Ride.updateOne({ _id: id }, { $set: { hidden } });
  return res.matchedCount > 0;
};

const moderationHooks = { targetTypes: ['ride', 'rideshare'], hide: setHidden(true), restore: setHidden(false) };

/** "Delete my data": remove the user's rides (and requests on them) and their own seat requests. */
async function deleteUserData(userId) {
  if (!userId || !canQuery(Ride)) return;
  const mine = await Ride.find({ driverId: userId }, { _id: 1 }).lean();
  await RideRequest.deleteMany({ $or: [{ passengerId: userId }, { rideId: { $in: mine.map((r) => String(r._id)) } }] });
  await Ride.deleteMany({ driverId: userId });
}

module.exports = { searchProvider, summaryProvider, moderationHooks, deleteUserData };
