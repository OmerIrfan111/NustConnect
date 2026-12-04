process.env.NODE_ENV = 'test';

const { validateReview, buildReviewFilter } = require('./validation');

const ENTITY_ID = '6b124fbc85398143ab4fb4cb';

describe('validateReview (Write a Review)', () => {
  const valid = {
    entityId: ENTITY_ID,
    rating: 4,
    title: 'Helpful and approachable',
    body: 'Explains every topic with examples and answers questions.',
  };

  test('accepts a valid review and defaults to anonymous', () => {
    expect(validateReview(valid)).toEqual({ ...valid, anonymous: true });
  });

  test('posting with your name is an explicit choice', () => {
    expect(validateReview({ ...valid, anonymous: false }).anonymous).toBe(false);
    expect(validateReview({ ...valid, anonymous: 'false' }).anonymous).toBe(false);
  });

  test('reports every invalid field', () => {
    try {
      validateReview({ entityId: 'nope', rating: 4.5, title: 'Hi', body: 'too short' });
      throw new Error('should have thrown');
    } catch (err) {
      expect(err.status).toBe(400);
      expect(Object.keys(err.details).sort()).toEqual(['body', 'entityId', 'rating', 'title']);
    }
  });

  test('ratings are whole stars from 1 to 5', () => {
    expect(() => validateReview({ ...valid, rating: 0 })).toThrow(/1 to 5/);
    expect(() => validateReview({ ...valid, rating: 6 })).toThrow(/1 to 5/);
  });
});

describe('buildReviewFilter (WF-05 tabs + filter bar)', () => {
  test('default: visible reviews only', () => {
    expect(buildReviewFilter({})).toEqual({ hidden: { $ne: true } });
    expect(buildReviewFilter({}, { staff: true })).toEqual({});
  });

  test('tab, place, rating, department and search', () => {
    const f = buildReviewFilter({
      type: 'teacher',
      entityId: ENTITY_ID,
      minRating: '4',
      department: 'SEECS',
      q: 'lab (2)',
    });
    expect(f).toMatchObject({ entityType: 'teacher', entityId: ENTITY_ID, rating: { $gte: 4 }, department: 'SEECS' });
    expect(f.$or[0].title).toEqual({ $regex: 'lab \\(2\\)', $options: 'i' });
  });

  test('junk values are ignored', () => {
    expect(buildReviewFilter({ type: 'library', entityId: 'x', minRating: '9' })).toEqual({ hidden: { $ne: true } });
  });
});

// ---------------------------------------------------------------- routes (models mocked in memory, no database)
const mockEntities = [];
const mockReviews = [];

jest.mock('./models/Entity', () => ({
  TYPES: ['teacher', 'cafe', 'hostel', 'mess', 'school'],
  findById: async (id) => mockEntities.find((e) => String(e._id) === String(id)) || null,
  find: () => ({
    sort: async () =>
      mockEntities.map((e) => ({ ...e, toPublic: (s = {}) => ({ id: String(e._id), name: e.name, ...s }) })),
  }),
}));
jest.mock('./models/Review', () => {
  const { Types } = require('mongoose');
  const wrap = (doc) =>
    doc && {
      ...doc,
      toPublic: (viewer) => ({
        id: String(doc._id),
        author: doc.anonymous
          ? { name: 'Anonymous Student', anonymous: true }
          : { name: doc.authorName, anonymous: false },
        mine: doc.authorId === viewer,
        rating: doc.rating,
      }),
    };
  return {
    exists: async (q) => mockReviews.some((r) => r.entityId === q.entityId && r.authorId === q.authorId),
    create: async (data) => {
      const doc = { _id: new Types.ObjectId(), hidden: false, ...data };
      mockReviews.push(doc);
      return wrap(doc);
    },
    findById: async (id) => wrap(mockReviews.find((r) => String(r._id) === String(id))),
    find: () => ({ sort: () => ({ limit: async () => mockReviews.filter((r) => !r.hidden).map(wrap) }) }),
    countDocuments: async () => mockReviews.filter((r) => !r.hidden).length,
    aggregate: async () => [],
  };
});

describe('reviews API', () => {
  const request = require('supertest');
  const express = require('express');
  const { errorHandler } = require('../../core/errors');
  const users = {
    ali: { id: 'u-ali', name: 'Ali Raza', role: 'student', verified: true },
    sara: { id: 'u-sara', name: 'Sara Khan', role: 'student', verified: true },
    mod: { id: 'u-mod', name: 'Mod', role: 'moderator', verified: true },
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
  app.use('/api/reviews', router);
  app.use(errorHandler);
  const as = (who) => ({
    get: (p) => request(app).get(p).set('x-test-user', who),
    post: (p, b) => request(app).post(p).set('x-test-user', who).send(b),
  });
  const review = {
    entityId: ENTITY_ID,
    rating: 5,
    title: 'Great coffee',
    body: 'Good coffee and a calm place to study.',
  };
  let id;

  beforeAll(() => {
    mockEntities.push({ _id: ENTITY_ID, name: 'NBS Coffee Corner', type: 'cafe', department: 'NBS' });
  });

  test('guests are refused', async () => {
    expect((await request(app).get('/api/reviews/reviews')).status).toBe(401);
  });

  test('write a review: copies the entity details, anonymous by default', async () => {
    const res = await as('ali').post('/api/reviews/reviews', review);
    expect(res.status).toBe(201);
    id = res.body.review.id;
    expect(res.body.review).toMatchObject({ author: { name: 'Anonymous Student' }, mine: true });
    expect(mockReviews[0]).toMatchObject({
      entityType: 'cafe',
      entityName: 'NBS Coffee Corner',
      department: 'NBS',
      authorId: 'u-ali',
    });
  });

  test('a second review of the same place is refused', async () => {
    const res = await as('ali').post('/api/reviews/reviews', { ...review, rating: 1 });
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/already reviewed NBS Coffee Corner/);
  });

  test('unknown place is a 400', async () => {
    expect(
      (await as('sara').post('/api/reviews/reviews', { ...review, entityId: '6b124fbc85398143ab4fb4cc' })).status,
    ).toBe(400);
  });

  test("other students never see the author's identity", async () => {
    const res = await as('sara').get(`/api/reviews/reviews/${id}`);
    expect(res.status).toBe(200);
    expect(res.body.review.mine).toBe(false);
    expect(JSON.stringify(res.body)).not.toMatch(/u-ali|Ali Raza/);
  });

  test('hidden reviews are 404 for students, visible to moderators', async () => {
    mockReviews[0].hidden = true;
    expect((await as('sara').get(`/api/reviews/reviews/${id}`)).status).toBe(404);
    expect((await as('mod').get(`/api/reviews/reviews/${id}`)).status).toBe(200);
    mockReviews[0].hidden = false;
  });
});
