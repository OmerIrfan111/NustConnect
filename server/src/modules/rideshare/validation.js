/**
 * Pure validation and query building for rideshare (no database access here, so it is unit-tested directly).
 * Times are Pakistan Standard Time (UTC+05:00, no daylight saving).
 */
const { HttpError } = require('../../core/errors');
const { MAX_SEATS, MAX_PRICE } = require('./models/Ride');

const TZ = 'Asia/Karachi';
const PKT_OFFSET = '+05:00';
const MAX_DAYS_AHEAD = 60;

/** Departure-time filter buckets (WF-03 "Departure time"), as hour ranges in PKT. */
const DEPARTURE_WINDOWS = {
  morning: [5, 12],
  afternoon: [12, 17],
  evening: [17, 24],
  night: [0, 5],
};

const clean = (value, max) =>
  String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, max);
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00${PKT_OFFSET}`));

/** Validates the Post a Ride form. Returns clean fields or throws 400 with per-field details. */
function validateRide(body = {}, now = new Date()) {
  const errors = {};
  const from = clean(body.from, 80);
  const to = clean(body.to, 80);
  if (from.length < 2) errors.from = 'Enter where the ride starts';
  if (to.length < 2) errors.to = 'Enter the destination';
  if (!errors.from && !errors.to && from.toLowerCase() === to.toLowerCase())
    errors.to = 'Destination must differ from the start';

  let departAt = null;
  const date = clean(body.date, 10);
  const time = clean(body.time, 5);
  if (!isDay(date)) errors.date = 'Choose a travel date';
  else if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) errors.time = 'Choose a departure time';
  else {
    departAt = new Date(`${date}T${time}:00${PKT_OFFSET}`);
    if (departAt <= now) errors.time = 'Departure must be in the future';
    else if (departAt - now > MAX_DAYS_AHEAD * 86400000)
      errors.date = `Post rides at most ${MAX_DAYS_AHEAD} days ahead`;
  }

  const seats = Number(body.seats);
  if (!Number.isInteger(seats) || seats < 1 || seats > MAX_SEATS)
    errors.seats = `Offer between 1 and ${MAX_SEATS} seats`;

  const price = Number(body.pricePerSeat);
  if (!Number.isInteger(price) || price < 0 || price > MAX_PRICE)
    errors.pricePerSeat = `Enter a price between PKR 0 and PKR ${MAX_PRICE.toLocaleString('en-US')}`;

  if (Object.keys(errors).length) throw new HttpError(400, Object.values(errors)[0], errors);
  return {
    from,
    to,
    departAt,
    seatsTotal: seats,
    seatsAvailable: seats,
    pricePerSeat: price,
    pickupPoint: clean(body.pickupPoint, 120),
    notes: clean(body.notes, 500),
  };
}

/** Validates a seat request against the ride and the requesting user. */
function validateSeatRequest(body = {}, ride, user, now = new Date()) {
  const seats = body.seats === undefined ? 1 : Number(body.seats);
  if (ride.driverId === user.id) throw new HttpError(409, 'You cannot request a seat on your own ride');
  if (ride.status !== 'open' || ride.departAt <= now)
    throw new HttpError(409, 'This ride is no longer taking requests');
  if (ride.seatsAvailable <= 0) throw new HttpError(409, 'This ride is full');
  if (!Number.isInteger(seats) || seats < 1)
    throw new HttpError(400, 'Request at least one seat', { seats: 'Request at least one seat' });
  if (seats > ride.seatsAvailable) {
    const left = ride.seatsAvailable === 1 ? '1 seat is' : `${ride.seatsAvailable} seats are`;
    throw new HttpError(400, `Only ${left} available`, { seats: `Only ${left} available` });
  }
  return { seats, message: clean(body.message, 300) };
}

/**
 * Turns the Find a Ride search + filters (WF-03) into a MongoDB filter. Only upcoming, open, visible rides are listed.
 * Query keys: from, to, date (YYYY-MM-DD), passengers, departure (morning|afternoon|evening|night), maxPrice, minSeats, pickup.
 */
function buildRideFilter(query = {}, { now = new Date(), staff = false } = {}) {
  const filter = { status: 'open', departAt: { $gt: now } };
  if (!staff) filter.hidden = { $ne: true };

  const from = clean(query.from, 80);
  const to = clean(query.to, 80);
  const pickup = clean(query.pickup, 120);
  if (from) filter.from = { $regex: escapeRegex(from), $options: 'i' };
  if (to) filter.to = { $regex: escapeRegex(to), $options: 'i' };
  if (pickup) filter.pickupPoint = { $regex: escapeRegex(pickup), $options: 'i' };

  const date = clean(query.date, 10);
  if (isDay(date)) {
    const start = new Date(`${date}T00:00:00${PKT_OFFSET}`);
    const end = new Date(start.getTime() + 86400000);
    filter.departAt = { $gt: start > now ? start : now, $lt: end };
  }

  const seatsNeeded = Math.max(Number(query.passengers) || 0, Number(query.minSeats) || 0);
  if (seatsNeeded > 0) filter.seatsAvailable = { $gte: Math.min(seatsNeeded, MAX_SEATS) };

  const maxPrice = Number(query.maxPrice);
  if (query.maxPrice !== undefined && query.maxPrice !== '' && Number.isFinite(maxPrice) && maxPrice >= 0) {
    filter.pricePerSeat = { $lte: maxPrice };
  }

  const window = DEPARTURE_WINDOWS[clean(query.departure, 12)];
  if (window) {
    const hour = { $hour: { date: '$departAt', timezone: TZ } };
    filter.$expr = { $and: [{ $gte: [hour, window[0]] }, { $lt: [hour, window[1]] }] };
  }
  return filter;
}

/**
 * Validates an edit of an existing ride by its driver. Only the fields sent are changed.
 * `acceptedSeats` = seats already promised to accepted passengers: the new total may not go below it.
 * Returns the fields to $set (seatsAvailable recomputed when seatsTotal changes).
 */
function validateRideUpdate(body = {}, ride, acceptedSeats = 0, now = new Date()) {
  if (ride.status !== 'open' || ride.departAt <= now) throw new HttpError(409, 'Only upcoming, open rides can be edited');
  const merged = {
    from: body.from ?? ride.from,
    to: body.to ?? ride.to,
    date: body.date,
    time: body.time,
    seats: body.seats ?? ride.seatsTotal,
    pricePerSeat: body.pricePerSeat ?? ride.pricePerSeat,
    pickupPoint: body.pickupPoint ?? ride.pickupPoint,
    notes: body.notes ?? ride.notes,
  };
  // Keep the old departure when no new date/time is sent.
  if (merged.date === undefined || merged.time === undefined) {
    const pkt = new Date(new Date(ride.departAt).getTime() + 5 * 3600000).toISOString();
    merged.date = merged.date ?? pkt.slice(0, 10);
    merged.time = merged.time ?? pkt.slice(11, 16);
  }
  const v = validateRide(merged, now);
  if (v.seatsTotal < acceptedSeats) {
    const msg = `${acceptedSeats} ${acceptedSeats === 1 ? 'seat is' : 'seats are'} already promised to passengers`;
    throw new HttpError(400, msg, { seats: msg });
  }
  return {
    from: v.from,
    to: v.to,
    departAt: v.departAt,
    seatsTotal: v.seatsTotal,
    seatsAvailable: v.seatsTotal - acceptedSeats,
    pricePerSeat: v.pricePerSeat,
    pickupPoint: v.pickupPoint,
    notes: v.notes,
  };
}

/**
 * Seat-request lifecycle (Phase 2). Decides whether `user` may apply `action` to `request` on `ride`.
 *   accept  (driver)    requested → accepted   takes request.seats from the ride
 *   decline (driver)    requested | accepted → declined   gives seats back if it was accepted
 *   cancel  (passenger) requested | accepted → cancelled  gives seats back if it was accepted
 * Returns { status, seatDelta } or throws 400 / 403 / 409.
 */
function planRequestAction(action, request, ride, user, now = new Date()) {
  const isDriver = ride.driverId === user.id;
  const isPassenger = request.passengerId === user.id;
  const live = ['requested', 'accepted'].includes(request.status);
  const giveBack = request.status === 'accepted' ? request.seats : 0;

  if (action === 'accept' || action === 'decline') {
    if (!isDriver) throw new HttpError(403, 'Only the driver can answer seat requests');
    if (action === 'accept') {
      if (request.status !== 'requested') throw new HttpError(409, `This request is already ${request.status}`);
      if (ride.status !== 'open' || ride.departAt <= now)
        throw new HttpError(409, 'This ride is no longer taking passengers');
      if (request.seats > ride.seatsAvailable) throw new HttpError(409, 'Not enough seats left on this ride');
      return { status: 'accepted', seatDelta: -request.seats };
    }
    if (!live) throw new HttpError(409, `This request is already ${request.status}`);
    return { status: 'declined', seatDelta: giveBack };
  }
  if (action === 'cancel') {
    if (!isPassenger) throw new HttpError(403, 'Only the passenger can cancel this request');
    if (!live) throw new HttpError(409, `This request is already ${request.status}`);
    return { status: 'cancelled', seatDelta: giveBack };
  }
  throw new HttpError(400, 'Action must be accept, decline or cancel');
}

/** A ride or bill id copied from a link (`/rides/<id>`, a full URL or the bare id). Returns '' when empty. */
function parseLinkedId(value, kind) {
  const raw = clean(value, 300);
  if (!raw) return '';
  const m = raw.match(/([a-f0-9]{24})\/?(?:[?#].*)?$/i);
  if (!m) throw new HttpError(400, `Paste a ${kind} link or id`, { [`${kind}Id`]: `Paste a ${kind} link or id` });
  return m[1].toLowerCase();
}

module.exports = {
  validateRide,
  validateRideUpdate,
  validateSeatRequest,
  planRequestAction,
  parseLinkedId,
  buildRideFilter,
  clean,
  isDay,
  DEPARTURE_WINDOWS,
  PKT_OFFSET,
  TZ,
  MAX_DAYS_AHEAD,
};
