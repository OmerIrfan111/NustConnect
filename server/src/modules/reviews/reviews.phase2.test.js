/** Review Hub Phase 2–3: entity page, compare, edit/delete own review, helpful votes, alumni directory, mentorship. */
const { validateReviewUpdate, REVIEW_SORTS } = require('./validation');
const {
  validateProfile,
  buildAlumniFilter,
  validateMentorshipRequest,
  planMentorshipAction,
} = require('./alumniValidation');

describe('rules', () => {
  test('review edits keep unsent fields and re-validate', () => {
    const existing = { entityId: '64b000000000000000000001', rating: 4, title: 'Good', body: 'x'.repeat(30), anonymous: true };
    expect(validateReviewUpdate({ rating: 2 }, existing)).toEqual({ rating: 2, title: 'Good', body: existing.body, anonymous: true });
    expect(() => validateReviewUpdate({ rating: 9 }, existing)).toThrow(/1 to 5/);
    expect(REVIEW_SORTS.helpful).toEqual({ helpfulCount: -1, createdAt: -1 });
  });

  test('alumni profile: headline, contact and batch rules', () => {
    expect(validateProfile({ headline: 'SWE at Careem', skills: 'React, react, Node' })).toMatchObject({
      skills: ['react', 'node'],
      contactPreference: 'in-app',
      contactValue: '',
      mentoring: true,
    });
    expect(() => validateProfile({ headline: 'x' })).toThrow(/headline/);
    expect(() => validateProfile({ headline: 'SWE', contactPreference: 'linkedin', contactValue: 'http://evil' })).toThrow(
      /LinkedIn/,
    );
    expect(
      validateProfile({ headline: 'SWE', contactPreference: 'linkedin', contactValue: 'https://www.linkedin.com/in/sara-k' })
        .contactValue,
    ).toBe('https://www.linkedin.com/in/sara-k');
    expect(() => validateProfile({ headline: 'SWE', batch: '99' })).toThrow(/year/);
  });

  test('directory filter', () => {
    const f = buildAlumniFilter({ q: 'careem', field: 'software', mentoring: 'true' });
    expect(f).toMatchObject({ hidden: { $ne: true }, field: 'software', mentoring: true });
    expect(f.$or).toHaveLength(5);
    expect(buildAlumniFilter({ field: 'magic' }).field).toBeUndefined();
  });

  test('mentorship requests and actions', () => {
    expect(() => validateMentorshipRequest({ topic: 'x' })).toThrow(/help with/);
    const req = { mentorId: 'm', studentId: 's', status: 'requested' };
    expect(planMentorshipAction('accept', req, { id: 'm' })).toBe('accepted');
    expect(() => planMentorshipAction('accept', req, { id: 's' })).toThrow(/mentor/);
    expect(planMentorshipAction('cancel', { ...req, status: 'accepted' }, { id: 's' })).toBe('cancelled');
    expect(() => planMentorshipAction('decline', { ...req, status: 'accepted' }, { id: 'm' })).toThrow(/already/);
    expect(() => planMentorshipAction('nuke', req, { id: 'm' })).toThrow(/accept, decline or cancel/);
  });
});

// ---------------------------------------------------------------- API (models mocked in memory)
const mockDb = { entities: [], reviews: [], alumni: [], mentorship: [] };
const mockNotify = jest.fn(async () => null);
jest.mock('../dashboard/notify', () => ({ notify: (...a) => mockNotify(...a) }));

function mockModel(key, toPublic, defaults = {}) {
  const { Types } = require('mongoose');
  const cmp = (v, cond) => {
    const vals = Array.isArray(v) ? v : [v];
    if (cond && typeof cond === 'object' && !(cond instanceof Date) && !Types.ObjectId.isValid(cond)) {
      return Object.entries(cond).every(([op, x]) => {
        if (op === '$in') return vals.some((y) => x.map(String).includes(String(y)));
        if (op === '$ne') return !vals.some((y) => String(y) === String(x));
        if (op === '$regex') return vals.some((y) => new RegExp(x, cond.$options).test(y));
        if (op === '$options') return true;
        throw new Error(`mock: unsupported ${op}`);
      });
    }
    return vals.some((y) => String(y) === String(cond));
  };
  const matches = (doc, q = {}) =>
    Object.entries(q).every(([k, c]) => (k === '$or' ? c.some((x) => matches(doc, x)) : cmp(doc[k], c)));
  const apply = (doc, u) => {
    Object.assign(doc, u.$set || {});
    for (const [k, v] of Object.entries(u.$inc || {})) doc[k] = (doc[k] || 0) + v;
    for (const [k, v] of Object.entries(u.$push || {})) doc[k] = [...(doc[k] || []), v];
    for (const [k, v] of Object.entries(u.$pull || {})) doc[k] = (doc[k] || []).filter((x) => x !== v);
  };
  const wrap = (doc) => doc && { ...doc, toPublic: (...a) => toPublic(doc, ...a) };
  const rows = () => mockDb[key];
  /** A thenable query: sort / limit / select / lean chain, resolving to one doc or a list. */
  const q = (get, many) => {
    let sortSpec = null;
    let n = Infinity;
    const chain = {
      sort: (s) => ((sortSpec = s), chain),
      limit: (x) => ((n = x), chain),
      select: () => chain,
      lean: () => chain,
      then: (res, rej) => {
        let out = get();
        if (many) {
          if (sortSpec) {
            const [[f, dir]] = Object.entries(sortSpec);
            out = [...out].sort((a, b) => (a[f] > b[f] ? dir : a[f] < b[f] ? -dir : 0));
          }
          out = out.slice(0, n).map(wrap);
        } else {
          if (sortSpec && Array.isArray(out)) out = [...out].reverse();
          out = wrap(Array.isArray(out) ? out[0] : out);
        }
        return Promise.resolve(out).then(res, rej);
      },
    };
    return chain;
  };
  const byId = (id) => rows().find((d) => String(d._id) === String(id));
  return {
    find: (query) => q(() => rows().filter((d) => matches(d, query)), true),
    findOne: (query) => q(() => rows().filter((d) => matches(d, query)), false),
    findById: (id) => q(() => byId(id), false),
    exists: async (query) => rows().some((d) => matches(d, query)),
    countDocuments: async (query) => rows().filter((d) => matches(d, query)).length,
    create: async (data) => {
      const doc = { _id: new Types.ObjectId(), ...defaults, ...data, createdAt: new Date() };
      rows().push(doc);
      return wrap(doc);
    },
    findOneAndUpdate: (query, u, opts = {}) =>
      q(() => {
        let doc = rows().find((d) => matches(d, query));
        if (!doc && opts.upsert) {
          doc = { _id: new Types.ObjectId(), ...defaults, ...(u.$setOnInsert || {}) };
          rows().push(doc);
        }
        if (doc) apply(doc, u);
        return doc;
      }, false),
    findByIdAndUpdate: (id, u) =>
      q(() => {
        const doc = byId(id);
        if (doc) apply(doc, u);
        return doc;
      }, false),
    updateMany: async (query, u) => {
      rows()
        .filter((d) => matches(d, query))
        .forEach((d) => apply(d, u));
      return {};
    },
    deleteOne: async (query) => {
      mockDb[key] = rows().filter((d) => !matches(d, query));
      return {};
    },
    deleteMany: async (query) => {
      mockDb[key] = rows().filter((d) => !matches(d, query));
      return {};
    },
    // Only the two pipelines the controllers use: $match then $group by '$rating' or '$entityId'.
    aggregate: async ([{ $match }, { $group }]) => {
      const list = rows().filter((d) => matches(d, $match));
      const by = $group._id.slice(1);
      const groups = new Map();
      for (const d of list) {
        const g = groups.get(d[by]) || { _id: d[by], n: 0, sum: 0 };
        g.n += 1;
        g.sum += d.rating;
        groups.set(d[by], g);
      }
      return [...groups.values()].map((g) => ({ _id: g._id, n: g.n, reviewCount: g.n, avgRating: g.sum / g.n }));
    },
  };
}

jest.mock('./models/Entity', () => {
  const actual = jest.requireActual('./models/Entity');
  return Object.assign(
    mockModel('entities', (d, stats) => actual.schema.methods.toPublic.call(d, stats)),
    { TYPES: actual.TYPES },
  );
});
jest.mock('./models/Review', () => {
  const actual = jest.requireActual('./models/Review');
  return mockModel('reviews', (d, viewer) => actual.schema.methods.toPublic.call(d, viewer), {
    hidden: false,
    helpfulIds: [],
    helpfulCount: 0,
    editedAt: null,
  });
});
jest.mock('./models/AlumniProfile', () => {
  const actual = jest.requireActual('./models/AlumniProfile');
  return Object.assign(
    mockModel('alumni', (d, opts) => actual.schema.methods.toPublic.call(d, opts), { hidden: false, mentoring: true }),
    { FIELDS: actual.FIELDS, CONTACTS: actual.CONTACTS },
  );
});
jest.mock('./models/Mentorship', () => {
  const actual = jest.requireActual('./models/Mentorship');
  return Object.assign(
    mockModel('mentorship', (d) => actual.schema.methods.toPublic.call(d), { status: 'requested', respondedAt: null }),
    { STATUSES: actual.STATUSES },
  );
});

describe('Review Hub Phase 2–3 API', () => {
  const request = require('supertest');
  const express = require('express');
  const { Types } = require('mongoose');
  const { errorHandler } = require('../../core/errors');
  const users = {
    ali: { id: 'u-ali', name: 'Ali', role: 'student', verified: true },
    sara: { id: 'u-sara', name: 'Sara', role: 'student', verified: true },
    alum: { id: 'u-alum', name: 'Hina Alumna', role: 'alumni', verified: true },
    admin: { id: 'u-admin', name: 'Admin', role: 'admin', verified: true },
  };
  jest.doMock('../auth/session', () => ({
    requireAuth: (req, res, next) => {
      req.user = users[req.headers['x-test-user']];
      return req.user ? next() : res.status(401).json({ message: 'Sign in required' });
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
    patch: (p, b) => request(app).patch(p).set('x-test-user', who).send(b),
    put: (p, b) => request(app).put(p).set('x-test-user', who).send(b),
    del: (p) => request(app).delete(p).set('x-test-user', who),
  });

  const cafeA = new Types.ObjectId();
  const cafeB = new Types.ObjectId();
  const teacher = new Types.ObjectId();
  let aliReview;

  beforeAll(async () => {
    mockDb.entities.push(
      { _id: cafeA, name: 'Concordia', type: 'cafe', department: '' },
      { _id: cafeB, name: 'Retro Cafe', type: 'cafe', department: '' },
      { _id: teacher, name: 'Dr. Khan', type: 'teacher', department: 'SEECS' },
    );
    const body = 'Good food and quick service, a bit crowded at lunch.';
    aliReview = (await as('ali').post('/api/reviews/reviews', { entityId: String(cafeA), rating: 4, title: 'Nice', body })).body
      .review.id;
    await as('sara').post('/api/reviews/reviews', { entityId: String(cafeA), rating: 2, title: 'Meh', body });
    await as('sara').post('/api/reviews/reviews', { entityId: String(cafeB), rating: 5, title: 'Great', body });
  });

  test('entity page: average, distribution and my review', async () => {
    const res = await as('ali').get(`/api/reviews/entities/${cafeA}`);
    expect(res.status).toBe(200);
    expect(res.body.entity).toMatchObject({ name: 'Concordia', avgRating: 3, reviewCount: 2 });
    expect(res.body.distribution).toEqual({ 1: 0, 2: 1, 3: 0, 4: 1, 5: 0 });
    expect(res.body.myReviewId).toBe(aliReview);
    expect((await as('ali').get('/api/reviews/entities/nope')).status).toBe(404);
  });

  test('compare two entities of the same tab only', async () => {
    const res = await as('ali').get(`/api/reviews/compare?ids=${cafeA},${cafeB}`);
    expect(res.status).toBe(200);
    expect(res.body.compare.map((c) => c.entity.avgRating)).toEqual([3, 5]);
    expect((await as('ali').get(`/api/reviews/compare?ids=${cafeA},${teacher}`)).status).toBe(400);
    expect((await as('ali').get(`/api/reviews/compare?ids=${cafeA},${cafeA}`)).status).toBe(400);
  });

  test('helpful votes: once per student, never on your own; voters stay private', async () => {
    expect((await as('ali').post(`/api/reviews/reviews/${aliReview}/helpful`)).status).toBe(409);
    mockNotify.mockClear();
    const first = await as('sara').post(`/api/reviews/reviews/${aliReview}/helpful`);
    expect(first.body).toEqual({ helpfulCount: 1, votedHelpful: true });
    expect(mockNotify).toHaveBeenCalledTimes(1);
    expect(mockNotify.mock.calls[0][0]).toBe('u-ali');
    expect((await as('sara').post(`/api/reviews/reviews/${aliReview}/helpful`)).body.helpfulCount).toBe(1);
    const view = await as('sara').get(`/api/reviews/reviews/${aliReview}`);
    expect(view.body.review).toMatchObject({ helpfulCount: 1, votedHelpful: true });
    expect(JSON.stringify(view.body)).not.toContain('u-sara');
    const undo = await as('sara').del(`/api/reviews/reviews/${aliReview}/helpful`);
    expect(undo.body).toEqual({ helpfulCount: 0, votedHelpful: false });
  });

  test('only the author edits; the average follows the edit', async () => {
    expect((await as('sara').patch(`/api/reviews/reviews/${aliReview}`, { rating: 1 })).status).toBe(403);
    const res = await as('ali').patch(`/api/reviews/reviews/${aliReview}`, { rating: 5, anonymous: false });
    expect(res.status).toBe(200);
    expect(res.body.review).toMatchObject({ rating: 5, edited: true, author: { name: 'Ali', anonymous: false } });
    expect((await as('ali').get(`/api/reviews/entities/${cafeA}`)).body.entity.avgRating).toBe(3.5);
  });

  test('only the author (or an admin) deletes; the average follows the delete', async () => {
    expect((await as('sara').del(`/api/reviews/reviews/${aliReview}`)).status).toBe(403);
    expect((await as('ali').del(`/api/reviews/reviews/${aliReview}`)).status).toBe(204);
    const page = await as('ali').get(`/api/reviews/entities/${cafeA}`);
    expect(page.body.entity).toMatchObject({ avgRating: 2, reviewCount: 1 });
    expect(page.body.myReviewId).toBeNull();
  });

  // ---------------------------------------------------------------- alumni + mentorship
  let profileId;
  let requestId;

  test('only alumni can join the directory', async () => {
    expect((await as('ali').put('/api/reviews/alumni/me', { headline: 'Student' })).status).toBe(403);
    const res = await as('alum').put('/api/reviews/alumni/me', {
      headline: 'Software Engineer at Careem',
      field: 'software',
      skills: 'react, node',
      contactPreference: 'email',
      contactValue: 'hina@example.com',
    });
    expect(res.status).toBe(200);
    expect(res.body.profile).toMatchObject({ name: 'Hina Alumna', contact: 'hina@example.com', mentoring: true });
    profileId = res.body.profile.id;
    const again = await as('alum').put('/api/reviews/alumni/me', { headline: 'Senior SWE at Careem', field: 'software' });
    expect(again.body.profile.id).toBe(profileId); // upsert, not a second profile
  });

  test('the directory lists the profile without contact details', async () => {
    await as('alum').put('/api/reviews/alumni/me', {
      headline: 'Senior SWE at Careem',
      field: 'software',
      contactPreference: 'email',
      contactValue: 'hina@example.com',
    });
    const list = await as('ali').get('/api/reviews/alumni?q=careem&mentoring=true');
    expect(list.body.total).toBe(1);
    expect(JSON.stringify(list.body)).not.toContain('hina@example.com');
    const one = await as('ali').get(`/api/reviews/alumni/${profileId}`);
    expect(one.body.profile.contact).toBeUndefined();
    expect(one.body.myRequest).toBeNull();
  });

  test('a student requests mentorship once; the mentor is notified', async () => {
    mockNotify.mockClear();
    expect((await as('ali').post(`/api/reviews/alumni/${profileId}/mentorship`, { topic: 'x' })).status).toBe(400);
    const res = await as('ali').post(`/api/reviews/alumni/${profileId}/mentorship`, { topic: 'Getting into backend roles' });
    expect(res.status).toBe(201);
    requestId = res.body.request.id;
    expect(mockNotify.mock.calls[0][0]).toBe('u-alum');
    expect((await as('ali').post(`/api/reviews/alumni/${profileId}/mentorship`, { topic: 'Again please' })).status).toBe(409);
    expect((await as('alum').post(`/api/reviews/alumni/${profileId}/mentorship`, { topic: 'Me me me' })).status).toBe(409);
  });

  test('the mentor accepts; then the student sees the contact', async () => {
    const inbox = await as('alum').get('/api/reviews/mentorship');
    expect(inbox.body.received).toHaveLength(1);
    expect((await as('ali').patch(`/api/reviews/mentorship/${requestId}`, { action: 'accept' })).status).toBe(403);
    expect((await as('sara').patch(`/api/reviews/mentorship/${requestId}`, { action: 'accept' })).status).toBe(404);
    mockNotify.mockClear();
    const ok = await as('alum').patch(`/api/reviews/mentorship/${requestId}`, { action: 'accept' });
    expect(ok.body.request.status).toBe('accepted');
    expect(mockNotify.mock.calls[0][0]).toBe('u-ali');
    const view = await as('ali').get(`/api/reviews/alumni/${profileId}`);
    expect(view.body.profile.contact).toBe('hina@example.com');
    expect(view.body.myRequest.status).toBe('accepted');
    expect((await as('sara').get(`/api/reviews/alumni/${profileId}`)).body.profile.contact).toBeUndefined();
  });

  test('leaving the directory removes the profile', async () => {
    expect((await as('alum').del('/api/reviews/alumni/me')).status).toBe(204);
    expect((await as('ali').get(`/api/reviews/alumni/${profileId}`)).status).toBe(404);
  });
});
