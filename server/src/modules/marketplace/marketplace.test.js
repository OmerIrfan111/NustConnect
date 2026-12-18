process.env.NODE_ENV = 'test';

const { validateItem, validateStatus, buildItemQuery } = require('./validation');

describe('validateItem (Post an Item)', () => {
  const valid = {
    title: 'Scientific Calculator',
    description: 'Casio fx-991, lightly used.',
    category: 'electronics',
    condition: 'good',
    price: '2500',
  };

  test('accepts multipart string fields and converts the price', () => {
    expect(validateItem(valid)).toEqual({
      ...valid,
      price: 2500,
      contactPreference: 'in-app',
      contactValue: '',
      projectType: '',
      components: [],
      hardwareCondition: '',
    });
  });

  test('reports every invalid field', () => {
    try {
      validateItem({ title: 'x', description: 'short', category: 'cars', condition: 'mint', price: '12.5' });
      throw new Error('should have thrown');
    } catch (err) {
      expect(err.status).toBe(400);
      expect(Object.keys(err.details).sort()).toEqual(['category', 'condition', 'description', 'price', 'title']);
    }
  });

  test('free items (PKR 0) are allowed, missing price is not', () => {
    expect(validateItem({ ...valid, price: '0' }).price).toBe(0);
    expect(() => validateItem({ ...valid, price: '' })).toThrow(/price/);
  });

  test('status must be available or sold', () => {
    expect(validateStatus({ status: 'sold' })).toBe('sold');
    expect(() => validateStatus({ status: 'gone' })).toThrow(/available or sold/);
  });
});

describe('buildItemQuery (WF-04 search, chips, filters, sort)', () => {
  const NOW = new Date('2026-12-18T00:00:00Z');
  const CUTOFF = new Date('2026-10-19T00:00:00Z'); // 60 days earlier: auto-archive
  const ACTIVE = [{ $or: [{ activeAt: { $gte: CUTOFF } }, { activeAt: { $exists: false }, createdAt: { $gte: CUTOFF } }] }];

  test('defaults: available, visible, not archived, newest first', () => {
    expect(buildItemQuery({}, { now: NOW })).toEqual({
      filter: { hidden: { $ne: true }, status: 'available', $and: ACTIVE },
      sort: { createdAt: -1 },
    });
  });

  test('chips, condition, price range and text search', () => {
    const { filter } = buildItemQuery({
      category: 'fyp',
      condition: 'like-new',
      minPrice: '1000',
      maxPrice: '3000',
      q: 'arduino (uno)',
    });
    expect(filter).toMatchObject({ category: 'fyp', condition: 'like-new', price: { $gte: 1000, $lte: 3000 } });
    expect(filter.$or[0].title).toEqual({ $regex: 'arduino \\(uno\\)', $options: 'i' });
  });

  test('status filter, staff visibility, my listings and sorting', () => {
    expect(buildItemQuery({ status: 'all' }).filter.status).toBeUndefined();
    expect(buildItemQuery({ status: 'sold' }).filter.status).toBe('sold');
    expect(buildItemQuery({}, { staff: true }).filter.hidden).toBeUndefined();
    expect(buildItemQuery({ mine: 'true' }, { userId: 'u1' }).filter.sellerId).toBe('u1');
    expect(buildItemQuery({ sort: 'price-asc' }).sort).toEqual({ price: 1, createdAt: -1 });
  });

  test('junk values fall back to the defaults', () => {
    expect(
      buildItemQuery(
        { category: 'cars', condition: 'mint', minPrice: 'x', status: 'stolen', sort: 'random', projectType: 'x' },
        { now: NOW },
      ),
    ).toEqual({
      filter: { hidden: { $ne: true }, status: 'available', $and: ACTIVE },
      sort: { createdAt: -1 },
    });
  });
});

// ---------------------------------------------------------------- routes (models mocked in memory, no database)
const mockItems = [];
const mockNotify = jest.fn(async () => null);

jest.mock('../dashboard/notify', () => ({ notify: (...args) => mockNotify(...args) }));
jest.mock('./models/Item', () => {
  const { Types } = require('mongoose');
  const wrap = (doc) =>
    doc && {
      ...doc,
      toPublic: () => ({ id: String(doc._id), title: doc.title, status: doc.status, seller: { id: doc.sellerId } }),
      save: async function save() {
        Object.assign(doc, { status: this.status });
      },
    };
  const byId = (id) => mockItems.find((r) => String(r._id) === String(id));
  return {
    CATEGORIES: ['electronics', 'books', 'hostel', 'fyp', 'other'],
    CONDITIONS: ['new', 'like-new', 'good', 'used'],
    STATUSES: ['available', 'sold'],
    MAX_PRICE: 1000000,
    find: () => ({ sort: () => ({ limit: async () => mockItems.map(wrap) }) }),
    countDocuments: async () => mockItems.length,
    findById: (id) => {
      const p = Promise.resolve(wrap(byId(id)));
      p.select = async () => wrap(byId(id));
      return p;
    },
    create: async (data) => {
      const doc = { _id: new Types.ObjectId(), status: 'available', hidden: false, interestedIds: [], ...data };
      mockItems.push(doc);
      return wrap(doc);
    },
    updateOne: async (q, update) => {
      const doc = byId(q._id);
      if (!doc || (q.interestedIds && doc.interestedIds.includes(q.interestedIds.$ne))) return { modifiedCount: 0 };
      doc.interestedIds.push(update.$addToSet.interestedIds);
      return { modifiedCount: 1 };
    },
    deleteOne: async (q) => {
      mockItems.splice(
        mockItems.findIndex((r) => String(r._id) === String(q._id)),
        1,
      );
      return { deletedCount: 1 };
    },
  };
});

describe('marketplace API', () => {
  const request = require('supertest');
  const express = require('express');
  const { errorHandler } = require('../../core/errors');
  const users = {
    seller: { id: 'u-seller', name: 'Sara Khan', role: 'student', verified: true, department: 'BSCS', batch: '2023' },
    buyer: { id: 'u-buyer', name: 'Ali Raza', role: 'student', verified: true },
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
  app.use('/api/marketplace', router);
  app.use(errorHandler);
  const as = (who) => {
    const r = (m, p) => request(app)[m](p).set('x-test-user', who);
    return {
      get: (p) => r('get', p),
      post: (p, b) => r('post', p).send(b),
      patch: (p, b) => r('patch', p).send(b),
      del: (p) => r('delete', p),
    };
  };
  let id;

  test('guests are refused', async () => {
    expect((await request(app).get('/api/marketplace/items')).status).toBe(401);
  });

  test('post an item (JSON, no photos): the signed-in user is the seller', async () => {
    const res = await as('seller').post('/api/marketplace/items', {
      title: 'Study Table',
      description: 'Wooden study table, some scratches.',
      category: 'hostel',
      condition: 'used',
      price: 3000,
    });
    expect(res.status).toBe(201);
    id = res.body.item.id;
    expect(mockItems[0]).toMatchObject({ sellerId: 'u-seller', sellerDepartment: 'BSCS', photos: [] });
  });

  test('contact seller notifies once and never twice; not on your own item', async () => {
    expect((await as('buyer').post(`/api/marketplace/items/${id}/interest`)).body).toEqual({
      contacted: true,
      alreadyContacted: false,
    });
    expect((await as('buyer').post(`/api/marketplace/items/${id}/interest`)).body.alreadyContacted).toBe(true);
    expect(mockNotify).toHaveBeenCalledTimes(1);
    expect(mockNotify).toHaveBeenCalledWith('u-seller', expect.objectContaining({ link: `/marketplace/${id}` }));
    expect((await as('seller').post(`/api/marketplace/items/${id}/interest`)).status).toBe(409);
  });

  test('details tell the buyer they already contacted, and the seller how many did', async () => {
    expect((await as('buyer').get(`/api/marketplace/items/${id}`)).body).toMatchObject({
      isSeller: false,
      contacted: true,
    });
    expect((await as('seller').get(`/api/marketplace/items/${id}`)).body).toMatchObject({
      isSeller: true,
      interestCount: 1,
    });
  });

  test('only the seller marks it sold; a sold item cannot be contacted', async () => {
    expect((await as('buyer').patch(`/api/marketplace/items/${id}/status`, { status: 'sold' })).status).toBe(403);
    const res = await as('seller').patch(`/api/marketplace/items/${id}/status`, { status: 'sold' });
    expect(res.status).toBe(200);
    expect(res.body.item.status).toBe('sold');
    expect((await as('buyer').post(`/api/marketplace/items/${id}/interest`)).status).toBe(409);
  });

  test('only the seller deletes', async () => {
    expect((await as('buyer').del(`/api/marketplace/items/${id}`)).status).toBe(403);
    expect((await as('seller').del(`/api/marketplace/items/${id}`)).status).toBe(204);
    expect((await as('buyer').get(`/api/marketplace/items/${id}`)).status).toBe(404);
  });
});
