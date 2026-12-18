/**
 * Pure validation and access rules for Trips & Meetups (no database access, unit-tested directly).
 * Times are Pakistan Standard Time (UTC+05:00).
 */
const { HttpError } = require('../../core/errors');
const { clean, isDay, parseLinkedId, PKT_OFFSET } = require('./validation');

const MAX_DAYS_AHEAD = 180;
const RSVP_CHOICES = ['going', 'maybe', 'declined'];

const at = (date, time) => new Date(`${date}T${time}:00${PKT_OFFSET}`);
const isTime = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

/**
 * Create / edit a trip. With `existing`, missing fields keep their old values (edit).
 * Returns clean fields or throws 400 with per-field details.
 */
function validateTrip(body = {}, { existing = null, now = new Date() } = {}) {
  const errors = {};
  const pick = (key, max) => clean(body[key] !== undefined ? body[key] : existing?.[key], max);

  const title = pick('title', 100);
  const destination = pick('destination', 120);
  if (title.length < 3) errors.title = 'Give the trip a name (3+ characters)';
  if (destination.length < 2) errors.destination = 'Enter where you are going';

  let startAt = existing?.startAt || null;
  if (body.date !== undefined || body.time !== undefined || !existing) {
    const date = clean(body.date, 10);
    const time = clean(body.time, 5);
    if (!isDay(date)) errors.date = 'Choose a date';
    else if (!isTime(time)) errors.time = 'Choose a start time';
    else {
      startAt = at(date, time);
      if (startAt <= now) errors.time = 'The trip must start in the future';
      else if (startAt - now > MAX_DAYS_AHEAD * 86400000) errors.date = `Plan trips at most ${MAX_DAYS_AHEAD} days ahead`;
    }
  }

  let endAt = existing?.endAt || null;
  if (body.endDate !== undefined || body.endTime !== undefined) {
    const endDate = clean(body.endDate, 10);
    const endTime = clean(body.endTime, 5) || '23:59';
    if (!endDate) endAt = null;
    else if (!isDay(endDate) || !isTime(endTime)) errors.endDate = 'Choose a valid end date';
    else {
      endAt = at(endDate, endTime);
      if (startAt && endAt <= startAt) errors.endDate = 'The trip must end after it starts';
    }
  }

  const visibility = pick('visibility', 10) || 'open';
  if (!['open', 'invite'].includes(visibility)) errors.visibility = 'Choose who can see the trip';

  let rideId = existing?.rideId || '';
  let billId = existing?.billId || '';
  try {
    if (body.rideId !== undefined) rideId = parseLinkedId(body.rideId, 'ride');
  } catch (e) {
    errors.rideId = e.message;
  }
  try {
    if (body.billId !== undefined) billId = parseLinkedId(body.billId, 'bill');
  } catch (e) {
    errors.billId = e.message;
  }

  if (Object.keys(errors).length) throw new HttpError(400, Object.values(errors)[0], errors);
  return {
    title,
    destination,
    description: pick('description', 1500),
    meetingPoint: pick('meetingPoint', 120),
    startAt,
    endAt,
    visibility,
    rideId,
    billId,
  };
}

/** Who can see a trip: open trips everyone; invite-only trips the organizer, invitees and staff. */
function canSeeTrip(trip, user) {
  if (!trip) return false;
  const staff = user && (user.role === 'moderator' || user.role === 'admin');
  if (trip.hidden && !staff) return false;
  if (trip.visibility === 'open' || staff) return true;
  return trip.organizerId === user.id || (trip.attendees || []).some((a) => a.userId === user.id);
}

/** RSVP rules. Returns the new status, or throws 400 / 403 / 409. */
function validateRsvp(body = {}, trip, user, now = new Date()) {
  const status = clean(body.status, 10);
  if (!RSVP_CHOICES.includes(status)) throw new HttpError(400, 'Answer going, maybe or declined');
  if (trip.organizerId === user.id) throw new HttpError(409, 'You are organizing this trip');
  if (trip.status !== 'planned' || new Date(trip.startAt) <= now) throw new HttpError(409, 'This trip is closed');
  const invited = (trip.attendees || []).some((a) => a.userId === user.id);
  if (trip.visibility === 'invite' && !invited) throw new HttpError(403, 'This trip is invite-only');
  return status;
}

/**
 * Invites from the organizer: [{ id, name }] from the user lookup (auth contract, never emails).
 * Drops the organizer, people already on the trip and duplicates. Throws 400 when nobody is left.
 */
function validateInvites(body = {}, trip, maxAttendees) {
  const raw = Array.isArray(body.users) ? body.users : [];
  const known = new Set([trip.organizerId, ...(trip.attendees || []).map((a) => a.userId)]);
  const out = [];
  for (const u of raw.slice(0, 50)) {
    const id = clean(u?.id, 64);
    const name = clean(u?.name, 80);
    if (!id || !name || known.has(id)) continue;
    known.add(id);
    out.push({ userId: id, name, status: 'invited', respondedAt: null });
  }
  if (!out.length) throw new HttpError(400, 'Choose at least one new person to invite');
  if ((trip.attendees || []).length + out.length > maxAttendees)
    throw new HttpError(400, `A trip can have at most ${maxAttendees} people`);
  return out;
}

/** GET /trips list filter. scope: upcoming (default) | mine | past. */
function buildTripFilter(query = {}, user, now = new Date()) {
  const scope = ['mine', 'past'].includes(query.scope) ? query.scope : 'upcoming';
  const staff = user && (user.role === 'moderator' || user.role === 'admin');
  const mine = { $or: [{ organizerId: user.id }, { 'attendees.userId': user.id }] };
  const filter = {};
  if (!staff) filter.hidden = { $ne: true };
  if (scope === 'mine') Object.assign(filter, mine, { startAt: { $gt: now } });
  else if (scope === 'past') Object.assign(filter, mine, { startAt: { $lte: now } });
  else Object.assign(filter, { status: 'planned', startAt: { $gt: now }, $or: [{ visibility: 'open' }, ...mine.$or] });
  const q = clean(query.q, 80);
  if (q) {
    const re = { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    filter.$and = [{ $or: [{ title: re }, { destination: re }, { description: re }] }];
  }
  return { filter, scope, sort: scope === 'past' ? { startAt: -1 } : { startAt: 1 } };
}

module.exports = { validateTrip, canSeeTrip, validateRsvp, validateInvites, buildTripFilter, RSVP_CHOICES };
