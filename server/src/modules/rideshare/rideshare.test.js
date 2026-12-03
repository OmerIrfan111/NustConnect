process.env.NODE_ENV = 'test';

const { validateRide, validateSeatRequest, buildRideFilter } = require('./validation');

const NOW = new Date('2026-12-03T05:00:00Z'); // 10:00 PKT
const ride = (over = {}) => ({
  driverId: 'd1',
  status: 'open',
  departAt: new Date('2026-12-04T03:00:00Z'),
  seatsAvailable: 2,
  ...over,
});

describe('validateRide (Post a Ride)', () => {
  const valid = {
    from: 'Islamabad F-10',
    to: 'NUST H-12',
    date: '2026-12-04',
    time: '08:00',
    seats: 3,
    pricePerSeat: 250,
  };

  test('accepts a valid ride and converts PKT date + time to UTC', () => {
    const r = validateRide(valid, NOW);
    expect(r.departAt.toISOString()).toBe('2026-12-04T03:00:00.000Z');
    expect(r).toMatchObject({ seatsTotal: 3, seatsAvailable: 3, pricePerSeat: 250, pickupPoint: '', notes: '' });
  });

  test('reports every invalid field', () => {
    try {
      validateRide({ from: 'A', to: '', date: 'x', seats: 0, pricePerSeat: 99999 }, NOW);
      throw new Error('should have thrown');
    } catch (err) {
      expect(err.status).toBe(400);
      expect(Object.keys(err.details).sort()).toEqual(['date', 'from', 'pricePerSeat', 'seats', 'to']);
    }
  });

  test('rejects a departure in the past, too far ahead, or the same start and destination', () => {
    expect(() => validateRide({ ...valid, date: '2026-12-03', time: '09:00' }, NOW)).toThrow(/future/);
    expect(() => validateRide({ ...valid, date: '2027-03-01' }, NOW)).toThrow(/at most 60 days/);
    expect(() => validateRide({ ...valid, to: 'islamabad f-10' }, NOW)).toThrow(/differ/);
  });

  test('a free ride (PKR 0) is allowed, fractional seats are not', () => {
    expect(validateRide({ ...valid, pricePerSeat: 0 }, NOW).pricePerSeat).toBe(0);
    expect(() => validateRide({ ...valid, seats: 1.5 }, NOW)).toThrow(/seats/);
  });
});

describe('validateSeatRequest', () => {
  const user = { id: 'p1' };

  test('defaults to one seat', () => {
    expect(validateSeatRequest({}, ride(), user, NOW)).toEqual({ seats: 1, message: '' });
  });

  test('blocks own ride, full ride, departed or cancelled ride, and too many seats', () => {
    expect(() => validateSeatRequest({}, ride({ driverId: 'p1' }), user, NOW)).toThrow(/own ride/);
    expect(() => validateSeatRequest({}, ride({ seatsAvailable: 0 }), user, NOW)).toThrow(/full/);
    expect(() => validateSeatRequest({}, ride({ departAt: new Date('2026-12-03T04:00:00Z') }), user, NOW)).toThrow(
      /no longer/,
    );
    expect(() => validateSeatRequest({}, ride({ status: 'cancelled' }), user, NOW)).toThrow(/no longer/);
    expect(() => validateSeatRequest({ seats: 3 }, ride(), user, NOW)).toThrow('Only 2 seats are available');
    expect(() => validateSeatRequest({ seats: 2 }, ride({ seatsAvailable: 1 }), user, NOW)).toThrow(
      'Only 1 seat is available',
    );
  });
});

describe('buildRideFilter (Find a Ride search + filters)', () => {
  test('lists only upcoming, open, visible rides by default', () => {
    expect(buildRideFilter({}, { now: NOW })).toEqual({
      status: 'open',
      departAt: { $gt: NOW },
      hidden: { $ne: true },
    });
  });

  test('moderators also see hidden rides', () => {
    expect(buildRideFilter({}, { now: NOW, staff: true }).hidden).toBeUndefined();
  });

  test('text fields are case-insensitive and regex-escaped', () => {
    const f = buildRideFilter({ from: 'F-10 (Markaz)', to: 'nust' }, { now: NOW });
    expect(f.from).toEqual({ $regex: 'F-10 \\(Markaz\\)', $options: 'i' });
    expect(f.to).toEqual({ $regex: 'nust', $options: 'i' });
  });

  test('date limits to that PKT day, never before now', () => {
    const f = buildRideFilter({ date: '2026-12-04' }, { now: NOW });
    expect(f.departAt).toEqual({ $gt: new Date('2026-12-03T19:00:00Z'), $lt: new Date('2026-12-04T19:00:00Z') });
    const today = buildRideFilter({ date: '2026-12-03' }, { now: NOW });
    expect(today.departAt.$gt).toEqual(NOW);
  });

  test('passengers / seats, price and departure window', () => {
    const f = buildRideFilter({ passengers: '2', minSeats: '3', maxPrice: '250', departure: 'morning' }, { now: NOW });
    expect(f.seatsAvailable).toEqual({ $gte: 3 });
    expect(f.pricePerSeat).toEqual({ $lte: 250 });
    expect(JSON.stringify(f.$expr)).toContain('Asia/Karachi');
  });

  test('ignores junk values', () => {
    const f = buildRideFilter(
      { date: 'tomorrow', passengers: 'x', maxPrice: 'abc', departure: 'teatime' },
      { now: NOW },
    );
    expect(f).toEqual({ status: 'open', departAt: { $gt: NOW }, hidden: { $ne: true } });
  });
});

// ---------------------------------------------------------------- routes (models mocked in memory, no database)
const mockRides = [];
const mockRequests = [];
const mockNotify = jest.fn(async () => null);

jest.mock('../dashboard/notify', () => ({ notify: (...args) => mockNotify(...args) }));
jest.mock('./models/Ride', () => {
  const { Types } = require('mongoose');
  const wrap = (doc) =>
    doc && {
      ...doc,
      toPublic: () => ({
        id: String(doc._id),
        from: doc.from,
        to: doc.to,
        seatsAvailable: doc.seatsAvailable,
        driver: { id: doc.driverId },
      }),
    };
  const chain = (rows) => ({ sort: () => ({ limit: async () => rows.map(wrap) }) });
  return {
    MAX_SEATS: 6,
    MAX_PRICE: 5000,
    find: () => chain(mockRides.filter((r) => !r.hidden)),
    countDocuments: async () => mockRides.filter((r) => !r.hidden).length,
    findById: async (id) => wrap(mockRides.find((r) => String(r._id) === String(id))),
    create: async (data) => {
      const doc = { _id: new Types.ObjectId(), status: 'open', hidden: false, ...data }; // schema defaults
      mockRides.push(doc);
      return wrap(doc);
    },
  };
});
jest.mock('./models/RideRequest', () => {
  const { Types } = require('mongoose');
  const wrap = (doc) =>
    doc && {
      ...doc,
      toPublic: () => ({ id: String(doc._id), seats: doc.seats, status: doc.status, passengerName: doc.passengerName }),
    };
  const match = (q) => (r) =>
    r.rideId === q.rideId &&
    (!q.passengerId || r.passengerId === q.passengerId) &&
    (!q.status || q.status.$in.includes(r.status));
  return {
    STATUSES: ['requested', 'accepted', 'declined', 'cancelled'],
    findOne: async (q) => wrap(mockRequests.find(match(q))),
    find: (q) => ({ sort: async () => mockRequests.filter(match(q)).map(wrap) }),
    create: async (data) => {
      const doc = { _id: new Types.ObjectId(), status: 'requested', ...data };
      mockRequests.push(doc);
      return wrap(doc);
    },
  };
});

describe('rideshare API', () => {
  const request = require('supertest');
  const express = require('express');
  const { errorHandler } = require('../../core/errors');
  const users = {
    driver: { id: 'u-driver', name: 'Sara Khan', role: 'student', verified: true, department: 'BSCS', batch: '2023' },
    passenger: { id: 'u-pass', name: 'Ali Raza', role: 'student', verified: true, department: 'BEE', batch: '2024' },
  };
  jest.doMock('../auth/session', () => ({
    requireAuth: (req, res, next) => {
      const u = users[req.headers['x-test-user']];
      if (!u) return res.status(401).json({ message: 'Sign in required' });
      req.user = u;
      return next();
    },
  }));
  const { router } = require('./index');
  const app = express();
  app.use(express.json());
  app.use('/api/rideshare', router);
  app.use(errorHandler);
  const as = (who) => ({
    get: (p) => request(app).get(p).set('x-test-user', who),
    post: (p, b) => request(app).post(p).set('x-test-user', who).send(b),
  });

  const tomorrow = new Date(Date.now() + 5 * 3600000 + 86400000).toISOString().slice(0, 10);
  let rideId;

  beforeAll(() => {
    mockRides.length = 0;
    mockRequests.length = 0;
  });

  test('guests are refused', async () => {
    expect((await request(app).get('/api/rideshare/rides')).status).toBe(401);
  });

  test('post a ride: the signed-in user is the driver', async () => {
    const res = await as('driver').post('/api/rideshare/rides', {
      from: 'Islamabad F-10',
      to: 'NUST H-12',
      date: tomorrow,
      time: '08:00',
      seats: 2,
      pricePerSeat: 250,
    });
    expect(res.status).toBe(201);
    rideId = res.body.ride.id;
    expect(mockRides[0]).toMatchObject({
      driverId: 'u-driver',
      driverName: 'Sara Khan',
      driverDepartment: 'BSCS',
      seatsAvailable: 2,
    });
  });

  test('invalid ride gives 400 with field details', async () => {
    const res = await as('driver').post('/api/rideshare/rides', { from: '', to: '' });
    expect(res.status).toBe(400);
    expect(res.body.details).toHaveProperty('from');
  });

  test('list rides', async () => {
    const res = await as('passenger').get('/api/rideshare/rides');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
  });

  test('driver cannot request their own ride', async () => {
    expect((await as('driver').post(`/api/rideshare/rides/${rideId}/requests`, {})).status).toBe(409);
  });

  test('passenger requests a seat once; the driver is notified', async () => {
    const res = await as('passenger').post(`/api/rideshare/rides/${rideId}/requests`, { seats: 1 });
    expect(res.status).toBe(201);
    expect(res.body.request.status).toBe('requested');
    expect(mockNotify).toHaveBeenCalledWith(
      'u-driver',
      expect.objectContaining({ title: 'New seat request', link: `/rides/${rideId}` }),
    );
    expect((await as('passenger').post(`/api/rideshare/rides/${rideId}/requests`, { seats: 1 })).status).toBe(409);
  });

  test('details: passenger sees their request, driver sees the request list', async () => {
    const p = await as('passenger').get(`/api/rideshare/rides/${rideId}`);
    expect(p.body).toMatchObject({ isDriver: false, myRequest: { status: 'requested' }, requests: [] });
    const d = await as('driver').get(`/api/rideshare/rides/${rideId}`);
    expect(d.body.isDriver).toBe(true);
    expect(d.body.requests).toHaveLength(1);
  });

  test('hidden or unknown rides are 404', async () => {
    mockRides[0].hidden = true;
    expect((await as('passenger').get(`/api/rideshare/rides/${rideId}`)).status).toBe(404);
    mockRides[0].hidden = false;
    expect((await as('passenger').get('/api/rideshare/rides/not-an-id')).status).toBe(404);
  });
});
