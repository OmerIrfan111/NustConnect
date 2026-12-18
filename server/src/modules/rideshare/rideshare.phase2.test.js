process.env.NODE_ENV = 'test';

/**
 * RideShare Phase 2–3: seat-request lifecycle, ride edit / cancel, My rides, Trips & Meetups, providers.
 * Models are replaced by a tiny in-memory store that understands the query operators this module uses.
 */
const { planRequestAction, validateRideUpdate, parseLinkedId } = require('./validation');
const { validateTrip, canSeeTrip, validateRsvp, validateInvites, buildTripFilter } = require('./tripValidation');

const NOW = new Date('2026-12-03T05:00:00Z'); // 10:00 PKT

describe('planRequestAction (seat-request lifecycle)', () => {
  const ride = (o = {}) => ({ driverId: 'd', status: 'open', departAt: new Date('2026-12-05T03:00:00Z'), seatsAvailable: 2, ...o });
  const req = (o = {}) => ({ passengerId: 'p', seats: 1, status: 'requested', ...o });
  const driver = { id: 'd' };
  const passenger = { id: 'p' };
  const stranger = { id: 'x' };

  test('driver accepts: seats are taken', () => {
    expect(planRequestAction('accept', req({ seats: 2 }), ride(), driver, NOW)).toEqual({ status: 'accepted', seatDelta: -2 });
  });

  test('accept refuses too many seats, a departed or cancelled ride, and a request that is not pending', () => {
    expect(() => planRequestAction('accept', req({ seats: 3 }), ride(), driver, NOW)).toThrow(/Not enough seats/);
    expect(() => planRequestAction('accept', req(), ride({ departAt: new Date('2026-12-01') }), driver, NOW)).toThrow(/no longer/);
    expect(() => planRequestAction('accept', req(), ride({ status: 'cancelled' }), driver, NOW)).toThrow(/no longer/);
    expect(() => planRequestAction('accept', req({ status: 'accepted' }), ride(), driver, NOW)).toThrow(/already accepted/);
  });

  test('decline and cancel give seats back only when the request was accepted', () => {
    expect(planRequestAction('decline', req(), ride(), driver, NOW)).toEqual({ status: 'declined', seatDelta: 0 });
    expect(planRequestAction('decline', req({ status: 'accepted', seats: 2 }), ride(), driver, NOW)).toEqual({
      status: 'declined',
      seatDelta: 2,
    });
    expect(planRequestAction('cancel', req({ status: 'accepted' }), ride(), passenger, NOW)).toEqual({
      status: 'cancelled',
      seatDelta: 1,
    });
  });

  test('only the driver answers, only the passenger cancels, finished requests cannot change', () => {
    expect(() => planRequestAction('accept', req(), ride(), passenger, NOW)).toThrow(expect.objectContaining({ status: 403 }));
    expect(() => planRequestAction('decline', req(), ride(), stranger, NOW)).toThrow(expect.objectContaining({ status: 403 }));
    expect(() => planRequestAction('cancel', req(), ride(), driver, NOW)).toThrow(expect.objectContaining({ status: 403 }));
    expect(() => planRequestAction('cancel', req({ status: 'declined' }), ride(), passenger, NOW)).toThrow(/already declined/);
    expect(() => planRequestAction('delete', req(), ride(), driver, NOW)).toThrow(expect.objectContaining({ status: 400 }));
  });
});

describe('validateRideUpdate', () => {
  const ride = {
    from: 'F-10',
    to: 'NUST H-12',
    departAt: new Date('2026-12-05T03:00:00Z'), // 08:00 PKT
    seatsTotal: 3,
    seatsAvailable: 1,
    pricePerSeat: 200,
    pickupPoint: '',
    notes: '',
    status: 'open',
  };

  test('keeps the old departure and recomputes free seats from the accepted ones', () => {
    const out = validateRideUpdate({ seats: 4, pricePerSeat: 250 }, ride, 2, NOW);
    expect(out.departAt.toISOString()).toBe('2026-12-05T03:00:00.000Z');
    expect(out).toMatchObject({ seatsTotal: 4, seatsAvailable: 2, pricePerSeat: 250 });
  });

  test('cannot drop below the seats already promised, or edit a past / cancelled ride', () => {
    expect(() => validateRideUpdate({ seats: 1 }, ride, 2, NOW)).toThrow(/already promised/);
    expect(() => validateRideUpdate({}, { ...ride, status: 'cancelled' }, 0, NOW)).toThrow(/upcoming/);
    expect(() => validateRideUpdate({}, { ...ride, departAt: new Date('2026-12-01') }, 0, NOW)).toThrow(/upcoming/);
  });
});

describe('parseLinkedId', () => {
  const id = '6b1b9ac475ccabaad8eb0ef0';
  test('accepts a bare id, a path or a full link', () => {
    expect(parseLinkedId(id, 'bill')).toBe(id);
    expect(parseLinkedId(`/bills/${id}`, 'bill')).toBe(id);
    expect(parseLinkedId(`https://nustconnect.onrender.com/rides/${id.toUpperCase()}?x=1`, 'ride')).toBe(id);
    expect(parseLinkedId('', 'ride')).toBe('');
  });
  test('rejects anything else', () => {
    expect(() => parseLinkedId('not a link', 'bill')).toThrow(expect.objectContaining({ status: 400, details: { billId: expect.any(String) } }));
  });
});

describe('trip rules', () => {
  const base = { title: 'Murree weekend', destination: 'Murree', date: '2026-12-12', time: '07:30' };

  test('validateTrip converts PKT date + time, defaults to open, parses links', () => {
    const t = validateTrip({ ...base, billId: '/bills/6b1b9ac475ccabaad8eb0ef0' }, { now: NOW });
    expect(t.startAt.toISOString()).toBe('2026-12-12T02:30:00.000Z');
    expect(t).toMatchObject({ visibility: 'open', billId: '6b1b9ac475ccabaad8eb0ef0', rideId: '', endAt: null });
  });

  test('validateTrip reports every bad field and checks the end time', () => {
    try {
      validateTrip({ title: 'x', destination: '', date: 'nope', visibility: 'secret', rideId: 'junk' }, { now: NOW });
      throw new Error('should throw');
    } catch (e) {
      expect(Object.keys(e.details).sort()).toEqual(['date', 'destination', 'rideId', 'title', 'visibility']);
    }
    expect(() => validateTrip({ ...base, endDate: '2026-12-11' }, { now: NOW })).toThrow(/end after/);
    expect(() => validateTrip({ ...base, date: '2026-12-02' }, { now: NOW })).toThrow(/future/);
  });

  test('an edit keeps fields that are not sent', () => {
    const existing = { title: 'Old', destination: 'Nathia Gali', startAt: new Date('2026-12-20T03:00:00Z'), visibility: 'invite', rideId: '', billId: '' };
    const t = validateTrip({ title: 'New name' }, { existing, now: NOW });
    expect(t).toMatchObject({ title: 'New name', destination: 'Nathia Gali', visibility: 'invite', startAt: existing.startAt });
  });

  test('canSeeTrip: open for all, invite-only for organizer, invitees and staff, hidden for staff only', () => {
    const t = { visibility: 'invite', organizerId: 'o', attendees: [{ userId: 'i', status: 'invited' }] };
    expect(canSeeTrip(t, { id: 'o' })).toBe(true);
    expect(canSeeTrip(t, { id: 'i' })).toBe(true);
    expect(canSeeTrip(t, { id: 'x' })).toBe(false);
    expect(canSeeTrip(t, { id: 'x', role: 'moderator' })).toBe(true);
    expect(canSeeTrip({ ...t, visibility: 'open' }, { id: 'x' })).toBe(true);
    expect(canSeeTrip({ ...t, visibility: 'open', hidden: true }, { id: 'x' })).toBe(false);
  });

  test('validateRsvp', () => {
    const t = { organizerId: 'o', visibility: 'open', status: 'planned', startAt: new Date('2026-12-12'), attendees: [] };
    expect(validateRsvp({ status: 'going' }, t, { id: 'x' }, NOW)).toBe('going');
    expect(() => validateRsvp({ status: 'yes' }, t, { id: 'x' }, NOW)).toThrow(/going, maybe/);
    expect(() => validateRsvp({ status: 'going' }, t, { id: 'o' }, NOW)).toThrow(/organizing/);
    expect(() => validateRsvp({ status: 'going' }, { ...t, status: 'cancelled' }, { id: 'x' }, NOW)).toThrow(/closed/);
    expect(() => validateRsvp({ status: 'going' }, { ...t, visibility: 'invite' }, { id: 'x' }, NOW)).toThrow(/invite-only/);
  });

  test('validateInvites drops the organizer, people already on the trip and duplicates', () => {
    const t = { organizerId: 'o', attendees: [{ userId: 'a' }] };
    const out = validateInvites({ users: [{ id: 'o', name: 'Org' }, { id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'b', name: 'B' }] }, t, 100);
    expect(out).toEqual([{ userId: 'b', name: 'B', status: 'invited', respondedAt: null }]);
    expect(() => validateInvites({ users: [{ id: 'a', name: 'A' }] }, t, 100)).toThrow(/at least one/);
    expect(() => validateInvites({ users: [{ id: 'c', name: 'C' }] }, t, 1)).toThrow(/at most 1/);
  });

  test('buildTripFilter scopes', () => {
    const u = { id: 'u' };
    expect(buildTripFilter({}, u, NOW).filter).toMatchObject({ status: 'planned', startAt: { $gt: NOW }, hidden: { $ne: true } });
    expect(buildTripFilter({ scope: 'past' }, u, NOW)).toMatchObject({ scope: 'past', sort: { startAt: -1 } });
    expect(buildTripFilter({ scope: 'mine' }, u, NOW).filter.$or).toEqual([{ organizerId: 'u' }, { 'attendees.userId': 'u' }]);
  });
});

// ---------------------------------------------------------------- API with an in-memory store
const mockDb = { rides: [], requests: [], trips: [] };
const mockNotify = jest.fn(async () => null);
jest.mock('../dashboard/notify', () => ({ notify: (...a) => mockNotify(...a) }));

/** Minimal Mongo-like model over an array: just the operators this module uses. */
function mockModel(key, toPublic, defaults = {}) {
  const { Types } = require('mongoose');
  const get = (doc, path) => path.split('.').reduce((v, k) => (Array.isArray(v) ? v.map((x) => x?.[k]) : v?.[k]), doc);
  const cmp = (v, cond) => {
    const vals = Array.isArray(v) ? v : [v];
    if (cond && typeof cond === 'object' && !(cond instanceof Date) && !Types.ObjectId.isValid(cond) && !Array.isArray(cond)) {
      return Object.entries(cond).every(([op, x]) => {
        if (op === '$in') return vals.some((y) => x.map(String).includes(String(y)));
        if (op === '$ne') return !vals.some((y) => String(y) === String(x));
        if (op === '$gt') return vals.some((y) => y > x);
        if (op === '$gte') return vals.some((y) => y >= x);
        if (op === '$lte') return vals.some((y) => y <= x);
        if (op === '$lt') return vals.some((y) => y < x);
        if (op === '$regex') return vals.some((y) => new RegExp(x, cond.$options).test(y));
        if (op === '$options') return true;
        if (op === '$elemMatch') return (Array.isArray(v) ? v : []).some((el) => matches(el, x));
        throw new Error(`mock: unsupported ${op}`);
      });
    }
    return vals.some((y) => String(y) === String(cond));
  };
  function matches(doc, q = {}) {
    return Object.entries(q).every(([k, cond]) => {
      if (k === '$or') return cond.some((c) => matches(doc, c));
      if (k === '$and') return cond.every((c) => matches(doc, c));
      if (k === '$expr') return true;
      if (k === 'attendees' && cond?.$elemMatch) return (doc.attendees || []).some((el) => matches(el, cond.$elemMatch));
      return cmp(get(doc, k), cond);
    });
  }
  function apply(doc, update, q) {
    for (const [k, v] of Object.entries(update.$set || {})) {
      if (k.startsWith('attendees.$.')) {
        const uid = q['attendees.userId'];
        const el = doc.attendees.find((a) => a.userId === uid);
        el[k.slice('attendees.$.'.length)] = v;
      } else doc[k] = v;
    }
    for (const [k, v] of Object.entries(update.$inc || {})) doc[k] = (doc[k] || 0) + v;
    for (const [k, v] of Object.entries(update.$push || {})) doc[k] = [...(doc[k] || []), ...(v.$each || [v])];
    for (const [k, v] of Object.entries(update.$pull || {})) doc[k] = (doc[k] || []).filter((el) => !matches(el, v));
    doc.updatedAt = new Date();
  }
  const wrap = (doc) => doc && { ...doc, attendees: doc.attendees && [...doc.attendees], toPublic: (...a) => toPublic(doc, ...a) };
  const rows = () => mockDb[key];
  const query = (list) => {
    let out = list;
    const chain = {
      sort: (s) => {
        const [[f, dir]] = Object.entries(s || { _id: 1 });
        out = [...out].sort((a, b) => (a[f] > b[f] ? dir : a[f] < b[f] ? -dir : 0));
        return chain;
      },
      limit: (n) => {
        out = out.slice(0, n);
        return chain;
      },
      lean: () => chain,
      then: (res, rej) => Promise.resolve(out.map(wrap)).then(res, rej),
    };
    return chain;
  };
  return {
    find: (q) => query(rows().filter((d) => matches(d, q))),
    findOne: async (q) => wrap(rows().find((d) => matches(d, q))),
    findById: async (id) => wrap(rows().find((d) => String(d._id) === String(id))),
    countDocuments: async (q) => rows().filter((d) => matches(d, q)).length,
    create: async (data) => {
      const doc = { _id: new Types.ObjectId(), ...defaults, ...data, createdAt: new Date(), updatedAt: new Date() };
      rows().push(doc);
      return wrap(doc);
    },
    findOneAndUpdate: async (q, u) => {
      const doc = rows().find((d) => matches(d, q));
      if (!doc) return null;
      apply(doc, u, q);
      return wrap(doc);
    },
    findByIdAndUpdate: async (id, u) => {
      const doc = rows().find((d) => String(d._id) === String(id));
      if (!doc) return null;
      apply(doc, u, {});
      return wrap(doc);
    },
    updateOne: async (q, u) => {
      const doc = rows().find((d) => matches(d, q));
      if (doc) apply(doc, u, q);
      return { matchedCount: doc ? 1 : 0 };
    },
    updateMany: async (q, u) => {
      const hit = rows().filter((d) => matches(d, q));
      hit.forEach((d) => apply(d, u, q));
      return { matchedCount: hit.length };
    },
    deleteMany: async (q) => {
      mockDb[key] = rows().filter((d) => !matches(d, q));
    },
  };
}

jest.mock('./models/Ride', () =>
  Object.assign(
    mockModel('rides', (d) => ({ id: String(d._id), from: d.from, to: d.to, seatsTotal: d.seatsTotal, seatsAvailable: d.seatsAvailable, status: d.status, departAt: d.departAt }), {
      status: 'open',
      hidden: false,
    }),
    { MAX_SEATS: 6, MAX_PRICE: 5000 },
  ),
);
jest.mock('./models/RideRequest', () =>
  mockModel('requests', (d) => ({ id: String(d._id), rideId: d.rideId, seats: d.seats, status: d.status }), { status: 'requested' }),
);
jest.mock('./models/Trip', () => {
  const { Types } = require('mongoose');
  return Object.assign(
    mockModel(
      'trips',
      (d, viewer) => ({
        id: String(d._id),
        title: d.title,
        status: d.status,
        visibility: d.visibility,
        rideId: d.rideId,
        billId: d.billId,
        myStatus: d.organizerId === viewer ? 'organizer' : (d.attendees.find((a) => a.userId === viewer) || {}).status || null,
        attendees: d.attendees.map((a) => ({ userId: a.userId, name: a.name, status: a.status })),
      }),
      { status: 'planned', hidden: false, attendees: [], rideId: '', billId: '', _t: Types },
    ),
    { MAX_ATTENDEES: 3 },
  );
});

describe('rideshare Phase 2–3 API', () => {
  const request = require('supertest');
  const express = require('express');
  const { errorHandler } = require('../../core/errors');
  const users = {
    driver: { id: 'u-driver', name: 'Sara Khan', role: 'student', verified: true },
    alice: { id: 'u-alice', name: 'Alice', role: 'student', verified: true },
    bob: { id: 'u-bob', name: 'Bob', role: 'student', verified: true },
    carol: { id: 'u-carol', name: 'Carol', role: 'student', verified: true },
    mod: { id: 'u-mod', name: 'Mod', role: 'moderator', verified: true },
  };
  jest.doMock('../auth/session', () => ({
    requireAuth: (req, res, next) => {
      req.user = users[req.headers['x-test-user']];
      return req.user ? next() : res.status(401).json({ message: 'Sign in required' });
    },
  }));
  const manifest = require('./index');
  const app = express();
  app.use(express.json());
  app.use('/api/rideshare', manifest.router);
  app.use(errorHandler);
  const as = (who) => ({
    get: (p) => request(app).get(p).set('x-test-user', who),
    post: (p, b = {}) => request(app).post(p).set('x-test-user', who).send(b),
    patch: (p, b = {}) => request(app).patch(p).set('x-test-user', who).send(b),
  });
  const day = (n) => new Date(Date.now() + 5 * 3600000 + n * 86400000).toISOString().slice(0, 10);

  let rideId;
  const reqIds = {};

  beforeAll(async () => {
    mockDb.rides.length = 0;
    mockDb.requests.length = 0;
    mockDb.trips.length = 0;
    const res = await as('driver').post('/api/rideshare/rides', {
      from: 'F-10',
      to: 'NUST H-12',
      date: day(2),
      time: '08:00',
      seats: 2,
      pricePerSeat: 200,
    });
    rideId = res.body.ride.id;
    for (const [who, seats] of [['alice', 1], ['bob', 1], ['carol', 1]]) {
      const r = await as(who).post(`/api/rideshare/rides/${rideId}/requests`, { seats });
      reqIds[who] = r.body.request.id;
    }
    mockNotify.mockClear();
  });

  const seatsLeft = () => mockDb.rides.find((r) => String(r._id) === rideId).seatsAvailable;

  test('only the driver can accept; accepting takes seats and notifies the passenger', async () => {
    expect((await as('alice').patch(`/api/rideshare/requests/${reqIds.bob}`, { action: 'accept' })).status).toBe(403);
    const res = await as('driver').patch(`/api/rideshare/requests/${reqIds.alice}`, { action: 'accept' });
    expect(res.status).toBe(200);
    expect(res.body.request.status).toBe('accepted');
    expect(seatsLeft()).toBe(1);
    expect(mockNotify).toHaveBeenCalledWith('u-alice', expect.objectContaining({ title: 'Seat request accepted' }));
  });

  test('a second accept of the same request is refused; the ride never overbooks', async () => {
    expect((await as('driver').patch(`/api/rideshare/requests/${reqIds.alice}`, { action: 'accept' })).status).toBe(409);
    expect((await as('driver').patch(`/api/rideshare/requests/${reqIds.bob}`, { action: 'accept' })).status).toBe(200);
    expect(seatsLeft()).toBe(0);
    const full = await as('driver').patch(`/api/rideshare/requests/${reqIds.carol}`, { action: 'accept' });
    expect(full.status).toBe(409);
    expect(seatsLeft()).toBe(0);
  });

  test('a passenger cancelling an accepted seat frees it and tells the driver', async () => {
    const res = await as('bob').patch(`/api/rideshare/requests/${reqIds.bob}`, { action: 'cancel' });
    expect(res.body.request.status).toBe('cancelled');
    expect(seatsLeft()).toBe(1);
    expect(mockNotify).toHaveBeenCalledWith('u-driver', expect.objectContaining({ title: 'Seat request cancelled' }));
  });

  test('the driver declines a pending request', async () => {
    const res = await as('driver').patch(`/api/rideshare/requests/${reqIds.carol}`, { action: 'decline' });
    expect(res.body.request.status).toBe('declined');
    expect(mockNotify).toHaveBeenCalledWith('u-carol', expect.objectContaining({ title: 'Seat request declined' }));
    const mine = await as('carol').get(`/api/rideshare/rides/${rideId}`);
    expect(mine.body.myRequest.status).toBe('declined'); // the latest request is shown even when it is finished
  });

  test('only the driver edits; seats cannot drop below the accepted ones; passengers are told', async () => {
    expect((await as('alice').patch(`/api/rideshare/rides/${rideId}`, { pricePerSeat: 1 })).status).toBe(403);
    const low = await as('driver').patch(`/api/rideshare/rides/${rideId}`, { seats: 0 });
    expect(low.status).toBe(400);
    mockNotify.mockClear();
    const ok = await as('driver').patch(`/api/rideshare/rides/${rideId}`, { seats: 4, pickupPoint: 'F-10 Markaz' });
    expect(ok.status).toBe(200);
    expect(ok.body.ride).toMatchObject({ seatsTotal: 4, seatsAvailable: 3 });
    expect(mockNotify).toHaveBeenCalledWith('u-alice', expect.objectContaining({ title: 'Ride updated' }));
  });

  test('My rides lists driving rides with pending counts and my requests with their ride', async () => {
    const d = await as('driver').get('/api/rideshare/mine');
    expect(d.body.driving).toHaveLength(1);
    expect(d.body.driving[0].pendingRequests).toBe(0);
    const a = await as('alice').get('/api/rideshare/mine');
    expect(a.body.requests[0]).toMatchObject({ request: { status: 'accepted' }, ride: { id: rideId } });
  });

  test('cancelling a ride cancels live requests and notifies passengers; strangers get 403', async () => {
    expect((await as('bob').post(`/api/rideshare/rides/${rideId}/cancel`)).status).toBe(403);
    mockNotify.mockClear();
    const res = await as('driver').post(`/api/rideshare/rides/${rideId}/cancel`);
    expect(res.status).toBe(200);
    expect(res.body.ride.status).toBe('cancelled');
    expect(mockDb.requests.find((r) => r.passengerId === 'u-alice').status).toBe('cancelled');
    expect(mockNotify).toHaveBeenCalledWith('u-alice', expect.objectContaining({ title: 'Ride cancelled' }));
    expect((await as('driver').post(`/api/rideshare/rides/${rideId}/cancel`)).status).toBe(409);
  });

  // ------------------------------------------------------------ trips
  let tripId;
  let inviteOnlyId;

  test('create a trip linked to a ride and a bill; unknown ride ids are refused', async () => {
    const bad = await as('driver').post('/api/rideshare/trips', {
      title: 'Murree trip',
      destination: 'Murree',
      date: day(5),
      time: '07:00',
      rideId: '6b1b9ac475ccabaad8eb0eff',
    });
    expect(bad.status).toBe(400);
    const res = await as('driver').post('/api/rideshare/trips', {
      title: 'Murree trip',
      destination: 'Murree',
      date: day(5),
      time: '07:00',
      rideId: `/rides/${rideId}`,
      billId: 'https://x.pk/bills/6b1b9ac475ccabaad8eb0ef0',
    });
    expect(res.status).toBe(201);
    tripId = res.body.trip.id;
    expect(res.body.trip).toMatchObject({ myStatus: 'organizer', rideId, billId: '6b1b9ac475ccabaad8eb0ef0' });
  });

  test('anyone can RSVP to an open trip; the organizer is told; RSVP can change', async () => {
    mockNotify.mockClear();
    const r = await as('alice').post(`/api/rideshare/trips/${tripId}/rsvp`, { status: 'going' });
    expect(r.status).toBe(200);
    expect(r.body.trip.myStatus).toBe('going');
    expect(mockNotify).toHaveBeenCalledWith('u-driver', expect.objectContaining({ title: 'Trip RSVP' }));
    const again = await as('alice').post(`/api/rideshare/trips/${tripId}/rsvp`, { status: 'maybe' });
    expect(again.body.trip.myStatus).toBe('maybe');
    expect(mockDb.trips[0].attendees).toHaveLength(1);
    expect((await as('driver').post(`/api/rideshare/trips/${tripId}/rsvp`, { status: 'going' })).status).toBe(409);
  });

  test('invite-only trips: hidden from strangers, invitees notified and can answer, capacity enforced', async () => {
    const res = await as('driver').post('/api/rideshare/trips', {
      title: 'Study group dinner',
      destination: 'Concordia 2',
      date: day(3),
      time: '19:00',
      visibility: 'invite',
    });
    inviteOnlyId = res.body.trip.id;
    expect((await as('bob').get(`/api/rideshare/trips/${inviteOnlyId}`)).status).toBe(404);
    expect((await as('bob').post(`/api/rideshare/trips/${inviteOnlyId}/rsvp`, { status: 'going' })).status).toBe(404);
    expect((await as('alice').post(`/api/rideshare/trips/${inviteOnlyId}/invite`, { users: [{ id: 'u-bob', name: 'Bob' }] })).status).toBe(404);

    mockNotify.mockClear();
    const inv = await as('driver').post(`/api/rideshare/trips/${inviteOnlyId}/invite`, {
      users: [{ id: 'u-bob', name: 'Bob' }, { id: 'u-carol', name: 'Carol' }],
    });
    expect(inv.body.invited).toBe(2);
    expect(mockNotify).toHaveBeenCalledWith('u-bob', expect.objectContaining({ title: 'You are invited to a trip' }));
    expect((await as('bob').get(`/api/rideshare/trips/${inviteOnlyId}`)).status).toBe(200);
    expect((await as('bob').post(`/api/rideshare/trips/${inviteOnlyId}/rsvp`, { status: 'going' })).body.trip.myStatus).toBe('going');
    const over = await as('driver').post(`/api/rideshare/trips/${inviteOnlyId}/invite`, {
      users: [{ id: 'u-alice', name: 'Alice' }, { id: 'u-mod', name: 'Mod' }],
    });
    expect(over.status).toBe(400); // MAX_ATTENDEES is 3 in this test
  });

  test('lists: upcoming shows open trips and mine; strangers never see invite-only trips', async () => {
    const alice = await as('alice').get('/api/rideshare/trips');
    expect(alice.body.trips.map((t) => t.id)).toEqual([tripId]);
    const bob = await as('bob').get('/api/rideshare/trips?scope=mine');
    expect(bob.body.trips.map((t) => t.id)).toEqual([inviteOnlyId]);
  });

  test('only the organizer edits or cancels; attendees are notified', async () => {
    expect((await as('alice').patch(`/api/rideshare/trips/${tripId}`, { title: 'Hijack' })).status).toBe(403);
    mockNotify.mockClear();
    const ok = await as('driver').patch(`/api/rideshare/trips/${tripId}`, { title: 'Murree weekend' });
    expect(ok.body.trip.title).toBe('Murree weekend');
    expect(mockNotify).toHaveBeenCalledWith('u-alice', expect.objectContaining({ title: 'Trip updated' }));
    const c = await as('driver').post(`/api/rideshare/trips/${tripId}/cancel`);
    expect(c.body.trip.status).toBe('cancelled');
    expect((await as('alice').post(`/api/rideshare/trips/${tripId}/rsvp`, { status: 'going' })).status).toBe(409);
  });

  test('providers: Upcoming Events in the summary, trips in search, moderation hides trips, delete-my-data', async () => {
    const sum = await manifest.summaryProvider('u-bob');
    expect(sum.stats).toEqual([{ label: 'Upcoming Events', value: 1 }]);
    expect(sum.recent.some((r) => r.url === `/trips/${inviteOnlyId}`)).toBe(true);

    const open = await as('driver').post('/api/rideshare/trips', { title: 'Hiking at Trail 5', destination: 'Margalla Hills', date: day(4), time: '06:30' });
    const found = await manifest.searchProvider('trail');
    expect(found).toEqual([expect.objectContaining({ type: 'trip', url: `/trips/${open.body.trip.id}` })]);
    expect(await manifest.searchProvider('concordia')).toEqual([]); // invite-only never in search

    expect(manifest.moderationHooks.targetTypes).toContain('trip');
    expect(await manifest.moderationHooks.hide(open.body.trip.id)).toBe(true);
    expect((await as('alice').get(`/api/rideshare/trips/${open.body.trip.id}`)).status).toBe(404);
    expect((await as('mod').get(`/api/rideshare/trips/${open.body.trip.id}`)).status).toBe(200);

    await manifest.deleteUserData('u-bob');
    expect(mockDb.trips.find((t) => String(t._id) === inviteOnlyId).attendees.map((a) => a.userId)).toEqual(['u-carol']);
    await manifest.deleteUserData('u-driver');
    expect(mockDb.trips).toHaveLength(0);
    expect(mockDb.rides).toHaveLength(0);
  });
});
