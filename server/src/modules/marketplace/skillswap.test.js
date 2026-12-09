process.env.NODE_ENV = 'test';

const { normalizeSkills, validateSkillPost, buildSkillQuery } = require('./validation');

describe('normalizeSkills', () => {
  test('accepts a list or a comma separated string, lower-cases, trims and removes duplicates', () => {
    expect(normalizeSkills(' React , python,REACT ,  C++ ')).toEqual(['react', 'python', 'c++']);
    expect(normalizeSkills(['Figma', 'figma', ' UI design '])).toEqual(['figma', 'ui design']);
  });

  test('drops empty, too long and odd-looking tags, and keeps at most 8', () => {
    expect(normalizeSkills(['', '   ', 'x'.repeat(31), '<script>', 'ok'])).toEqual(['ok']);
    expect(normalizeSkills('a1,b2,c3,d4,e5,f6,g7,h8,i9,j10')).toHaveLength(8);
    expect(normalizeSkills(undefined)).toEqual([]);
    expect(normalizeSkills(42)).toEqual([]);
  });
});

describe('validateSkillPost', () => {
  const valid = {
    kind: 'offer',
    title: 'Python tutoring for CS-101',
    description: 'I can help with loops, functions and the first assignment.',
    skills: 'python, tutoring',
    contactPreference: 'in-app',
  };

  test('returns clean values with normalised skills', () => {
    expect(validateSkillPost(valid)).toEqual({ ...valid, skills: ['python', 'tutoring'] });
  });

  test('reports every invalid field', () => {
    try {
      validateSkillPost({ kind: 'sell', title: 'x', description: 'short', skills: '', contactPreference: 'pigeon' });
      throw new Error('should have thrown');
    } catch (err) {
      expect(err.status).toBe(400);
      expect(Object.keys(err.details).sort()).toEqual(['contactPreference', 'description', 'kind', 'skills', 'title']);
    }
  });

  test('contact preference defaults to in-app', () => {
    const rest = { ...valid };
    delete rest.contactPreference;
    expect(validateSkillPost(rest).contactPreference).toBe('in-app');
  });

  test('a partial update only validates and returns the fields that were sent', () => {
    expect(validateSkillPost({ title: 'New title here' }, { partial: true })).toEqual({ title: 'New title here' });
    expect(validateSkillPost({ status: 'closed' }, { partial: true })).toEqual({ status: 'closed' });
    expect(() => validateSkillPost({ title: 'x' }, { partial: true })).toThrow(/title/i);
    expect(() => validateSkillPost({ status: 'gone' }, { partial: true })).toThrow(/open or closed/);
    expect(() => validateSkillPost({}, { partial: true })).toThrow(/Nothing to update/);
  });
});

describe('buildSkillQuery', () => {
  test('defaults: open and visible posts, newest first', () => {
    expect(buildSkillQuery({})).toEqual({ filter: { hidden: { $ne: true }, status: 'open' }, sort: { createdAt: -1 } });
  });

  test('kind, skill tag, text search, my posts and status', () => {
    const { filter } = buildSkillQuery({ kind: 'team', skill: ' React ', q: 'fyp (team)', mine: 'true', status: 'all' }, { userId: 'u1' });
    expect(filter).toMatchObject({ kind: 'team', skills: 'react', ownerId: 'u1' });
    expect(filter.status).toBeUndefined();
    expect(filter.$or).toHaveLength(3);
    expect(filter.$or[0].title).toEqual({ $regex: 'fyp \\(team\\)', $options: 'i' });
  });

  test('staff also see hidden posts; junk values fall back to the defaults', () => {
    expect(buildSkillQuery({}, { staff: true }).filter.hidden).toBeUndefined();
    expect(buildSkillQuery({ kind: 'cars', status: 'stolen', mine: 'maybe', skill: '<b>' })).toEqual({
      filter: { hidden: { $ne: true }, status: 'open' },
      sort: { createdAt: -1 },
    });
  });
});

// ---------------------------------------------------------------- routes (SkillPost mocked in memory, no database)
const mockPosts = [];
const mockNotify = jest.fn(async () => null);

jest.mock('../dashboard/notify', () => ({ notify: (...args) => mockNotify(...args) }));
jest.mock('./models/SkillPost', () => {
  const { Types } = require('mongoose');
  const KINDS = ['offer', 'request', 'team'];
  const matches = (doc, filter) =>
    Object.entries(filter).every(([key, cond]) => {
      if (key === '$or') return cond.some((sub) => matches(doc, sub));
      const value = doc[key];
      if (cond && typeof cond === 'object' && '$ne' in cond) return value !== cond.$ne;
      if (cond && typeof cond === 'object' && '$regex' in cond) {
        const re = new RegExp(cond.$regex, cond.$options);
        return Array.isArray(value) ? value.some((v) => re.test(v)) : re.test(String(value));
      }
      return Array.isArray(value) ? value.includes(cond) : value === cond;
    });
  const wrap = (doc) =>
    doc && {
      ...doc,
      toPublic: () => ({
        id: String(doc._id),
        kind: doc.kind,
        title: doc.title,
        status: doc.status,
        skills: doc.skills,
        owner: { id: doc.ownerId, name: doc.ownerName },
        contactPreference: doc.contactPreference,
      }),
    };
  const byId = (id) => mockPosts.find((r) => String(r._id) === String(id));
  const rows = (filter) => mockPosts.filter((r) => matches(r, filter));
  const thenable = (list) => {
    const chain = { sort: () => chain, limit: () => chain, lean: async () => list, then: (res, rej) => Promise.resolve(list.map(wrap)).then(res, rej) };
    return chain;
  };
  return {
    KINDS,
    CONTACTS: ['in-app', 'email', 'phone'],
    STATUSES: ['open', 'closed'],
    MAX_SKILLS: 8,
    MAX_OPEN_POSTS: 20,
    find: (filter) => thenable(rows(filter)),
    countDocuments: async (filter) => rows(filter).length,
    aggregate: async (pipeline) => {
      const match = pipeline.find((s) => s.$match).$match;
      const counts = {};
      rows(match).forEach((r) => r.skills.forEach((s) => (counts[s] = (counts[s] || 0) + 1)));
      return Object.entries(counts)
        .map(([_id, count]) => ({ _id, count }))
        .sort((a, b) => b.count - a.count);
    },
    findById: (id) => {
      const p = Promise.resolve(wrap(byId(id)));
      p.select = async () => wrap(byId(id));
      return p;
    },
    findByIdAndUpdate: async (id, patch) => {
      const doc = byId(id);
      if (!doc) return null;
      Object.assign(doc, patch.$set || patch);
      return wrap(doc);
    },
    create: async (data) => {
      const doc = { _id: new Types.ObjectId(), status: 'open', hidden: false, interestedIds: [], createdAt: new Date(), ...data };
      mockPosts.push(doc);
      return wrap(doc);
    },
    updateOne: async (q, update) => {
      const doc = byId(q._id);
      if (!doc) return { matchedCount: 0, modifiedCount: 0 };
      if (update.$set) Object.assign(doc, update.$set);
      if (update.$addToSet) {
        if (q.interestedIds && doc.interestedIds.includes(q.interestedIds.$ne)) return { matchedCount: 1, modifiedCount: 0 };
        doc.interestedIds.push(update.$addToSet.interestedIds);
      }
      return { matchedCount: 1, modifiedCount: 1 };
    },
    updateMany: async (q, update) => {
      mockPosts.filter((r) => r.interestedIds.includes(q.interestedIds)).forEach((r) => (r.interestedIds = r.interestedIds.filter((i) => i !== update.$pull.interestedIds)));
      return {};
    },
    deleteOne: async (q) => {
      const i = mockPosts.findIndex((r) => String(r._id) === String(q._id));
      if (i >= 0) mockPosts.splice(i, 1);
      return { deletedCount: i >= 0 ? 1 : 0 };
    },
    deleteMany: async (q) => {
      const keep = mockPosts.filter((r) => !matches(r, q));
      const removed = mockPosts.length - keep.length;
      mockPosts.length = 0;
      mockPosts.push(...keep);
      return { deletedCount: removed };
    },
  };
});

describe('SkillSwap API', () => {
  const request = require('supertest');
  const express = require('express');
  const { errorHandler } = require('../../core/errors');
  const users = {
    owner: { id: 'u-owner', name: 'Sara Khan', role: 'student', verified: true },
    other: { id: 'u-other', name: 'Ali Raza', role: 'student', verified: true },
    mod: { id: 'u-mod', name: 'Mona Moderator', role: 'moderator', verified: true },
    admin: { id: 'u-admin', name: 'Admin', role: 'admin', verified: true },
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
    return { get: (p) => r('get', p), post: (p, b) => r('post', p).send(b), patch: (p, b) => r('patch', p).send(b), del: (p) => r('delete', p) };
  };
  const BASE = '/api/marketplace/skills';
  const offer = { kind: 'offer', title: 'Python tutoring for CS-101', description: 'I can help with loops and the first assignment.', skills: 'python, tutoring' };
  const create = (who, body = offer) => as(who).post(BASE, body);
  let id;

  beforeEach(() => {
    mockNotify.mockClear();
  });

  test('guests are refused everywhere', async () => {
    expect((await request(app).get(BASE)).status).toBe(401);
    expect((await request(app).post(BASE).send(offer)).status).toBe(401);
  });

  test('create: the signed-in user is the owner, whatever the request says', async () => {
    const res = await create('owner', { ...offer, ownerId: 'someone-else', hidden: true, status: 'closed', isSample: true });
    expect(res.status).toBe(201);
    id = res.body.post.id;
    expect(mockPosts[0]).toMatchObject({ ownerId: 'u-owner', ownerName: 'Sara Khan', ownerVerified: true, status: 'open', hidden: false });
    expect(mockPosts[0].isSample).toBeUndefined();
    expect(mockPosts[0].skills).toEqual(['python', 'tutoring']);
  });

  test('create: invalid input is a 400 with the offending fields', async () => {
    const res = await create('owner', { kind: 'sell', title: 'x' });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.details)).toEqual(expect.arrayContaining(['kind', 'title', 'description', 'skills']));
  });

  test('list: filters by kind, skill and text; closed posts are left out by default', async () => {
    await create('owner', { kind: 'request', title: 'Need help with Figma', description: 'Looking for someone to review my designs.', skills: 'figma, ui' });
    await create('other', { kind: 'team', title: 'FYP team needs a React dev', description: 'Final year project on campus navigation.', skills: 'react, node' });

    const all = await as('other').get(BASE);
    expect(all.body.total).toBe(3);
    expect((await as('other').get(`${BASE}?kind=request`)).body.posts.map((p) => p.title)).toEqual(['Need help with Figma']);
    expect((await as('other').get(`${BASE}?skill=React`)).body.posts.map((p) => p.kind)).toEqual(['team']);
    expect((await as('other').get(`${BASE}?q=assignment`)).body.posts.map((p) => p.kind)).toEqual(['offer']);
    expect((await as('other').get(`${BASE}?q=figma`)).body.total).toBe(1); // matches a skill tag as well as text
    expect((await as('other').get(`${BASE}?mine=true`)).body.posts.map((p) => p.owner.id)).toEqual(['u-other']);
  });

  test('list: returns the most used skills for the filter chips', async () => {
    const { topSkills } = (await as('other').get(BASE)).body;
    expect(topSkills).toEqual(expect.arrayContaining([{ skill: 'python', count: 1 }, { skill: 'react', count: 1 }]));
  });

  test('details: owner flag, and only the owner sees how many people got in touch', async () => {
    expect((await as('other').get(`${BASE}/${id}`)).body).toMatchObject({ isOwner: false, contacted: false });
    expect((await as('other').get(`${BASE}/${id}`)).body.interestCount).toBeUndefined();
    expect((await as('owner').get(`${BASE}/${id}`)).body).toMatchObject({ isOwner: true, interestCount: 0 });
    expect((await as('other').get(`${BASE}/${'a'.repeat(24)}`)).status).toBe(404);
    expect((await as('other').get(`${BASE}/not-an-id`)).status).toBe(404);
  });

  test('contact: notifies the owner once per person, never for your own or a closed post', async () => {
    expect((await as('other').post(`${BASE}/${id}/interest`)).body).toEqual({ contacted: true, alreadyContacted: false });
    expect((await as('other').post(`${BASE}/${id}/interest`)).body.alreadyContacted).toBe(true);
    expect(mockNotify).toHaveBeenCalledTimes(1);
    expect(mockNotify).toHaveBeenCalledWith('u-owner', expect.objectContaining({ link: `/skillswap/${id}`, important: true }));
    expect((await as('owner').post(`${BASE}/${id}/interest`)).status).toBe(409);
    expect((await as('other').get(`${BASE}/${id}`)).body.contacted).toBe(true);
    expect((await as('owner').get(`${BASE}/${id}`)).body.interestCount).toBe(1);
  });

  test('edit: only the owner (403 for anyone else, even a moderator); close and reopen', async () => {
    for (const who of ['other', 'mod']) {
      expect((await as(who).patch(`${BASE}/${id}`, { title: 'Hijacked title' })).status).toBe(403);
    }
    expect(mockPosts[0].title).toBe('Python tutoring for CS-101');

    const edited = await as('owner').patch(`${BASE}/${id}`, { title: 'Python and Java tutoring', skills: ['python', 'java'] });
    expect(edited.status).toBe(200);
    expect(mockPosts[0]).toMatchObject({ title: 'Python and Java tutoring', skills: ['python', 'java'] });

    expect((await as('owner').patch(`${BASE}/${id}`, { status: 'closed' })).body.post.status).toBe('closed');
    expect((await as('other').post(`${BASE}/${id}/interest`)).status).toBe(409); // closed
    expect((await as('other').get(BASE)).body.posts.map((p) => p.id)).not.toContain(id); // left out of the default list
    expect((await as('owner').get(`${BASE}?mine=true&status=all`)).body.posts.map((p) => p.id)).toContain(id);
    expect((await as('owner').patch(`${BASE}/${id}`, { status: 'open' })).body.post.status).toBe('open');
  });

  test('edit: invalid values are a 400, and owner or hidden cannot be changed through the body', async () => {
    expect((await as('owner').patch(`${BASE}/${id}`, { title: 'x' })).status).toBe(400);
    expect((await as('owner').patch(`${BASE}/${id}`, {})).status).toBe(400);
    await as('owner').patch(`${BASE}/${id}`, { description: 'Updated description for the post.', ownerId: 'u-other', hidden: true });
    expect(mockPosts[0]).toMatchObject({ ownerId: 'u-owner', hidden: false });
  });

  test('a hidden post is invisible to students (list and URL) and still visible to staff', async () => {
    mockPosts[0].hidden = true;
    expect((await as('other').get(`${BASE}/${id}`)).status).toBe(404);
    expect((await as('other').post(`${BASE}/${id}/interest`)).status).toBe(404);
    expect((await as('other').get(BASE)).body.posts.map((p) => p.id)).not.toContain(id);
    expect((await as('mod').get(BASE)).body.posts.map((p) => p.id)).toContain(id);
    expect((await as('mod').get(`${BASE}/${id}`)).status).toBe(200);
    mockPosts[0].hidden = false;
  });

  test('anti-spam: at most 20 open posts per person', async () => {
    for (let i = 0; i < 19; i++) await create('admin', { ...offer, title: `Spam post number ${i}` });
    expect((await create('admin')).status).toBe(201);
    const blocked = await create('admin');
    expect(blocked.status).toBe(409);
    expect(blocked.body.message).toMatch(/20/);
    mockPosts.splice(0, mockPosts.length, ...mockPosts.filter((p) => p.ownerId !== 'u-admin'));
  });

  test('delete: the owner or an admin; other students and moderators get 403', async () => {
    expect((await as('other').del(`${BASE}/${id}`)).status).toBe(403);
    expect((await as('mod').del(`${BASE}/${id}`)).status).toBe(403);
    expect(mockPosts.some((p) => String(p._id) === id)).toBe(true);
    expect((await as('owner').del(`${BASE}/${id}`)).status).toBe(204);
    expect((await as('other').get(`${BASE}/${id}`)).status).toBe(404);

    const again = (await create('owner')).body.post.id;
    expect((await as('admin').del(`${BASE}/${again}`)).status).toBe(204);
  });
});

describe('SkillSwap in the module contracts', () => {
  const providers = require('./providers');
  const SkillPost = require('./models/SkillPost');
  const { Types } = require('mongoose');

  beforeEach(() => {
    mockPosts.length = 0;
  });
  const add = (over) => {
    const doc = {
      _id: new Types.ObjectId(),
      kind: 'offer',
      title: 'Guitar lessons',
      description: 'Beginner friendly guitar lessons.',
      skills: ['guitar'],
      ownerId: 'u-owner',
      status: 'open',
      hidden: false,
      interestedIds: [],
      createdAt: new Date(),
      ...over,
    };
    mockPosts.push(doc);
    return doc;
  };

  test('global search finds open, visible skill posts and links to the SkillSwap page', async () => {
    const hit = add({});
    add({ title: 'Guitar team', hidden: true });
    add({ title: 'Guitar lessons closed', status: 'closed' });
    const results = await providers.searchProvider('guitar', { limit: 10 });
    expect(results).toEqual([{ id: String(hit._id), title: 'Guitar lessons', snippet: expect.stringContaining('Offer'), type: 'skill', url: `/skillswap/${hit._id}` }]);
    expect(await providers.searchProvider('', {})).toEqual([]);
  });

  test('moderators can hide and restore a post through the hooks, and report type names resolve here', async () => {
    const post = add({});
    expect(providers.moderationHooks.targetTypes).toEqual(expect.arrayContaining(['item', 'skillpost', 'skill']));
    expect(await providers.moderationHooks.hide(String(post._id))).toBe(true);
    expect(post.hidden).toBe(true);
    expect(await providers.moderationHooks.restore(String(post._id))).toBe(true);
    expect(post.hidden).toBe(false);
    expect(await providers.moderationHooks.hide(String(new Types.ObjectId()))).toBe(false); // nothing to hide: admin must not log a success
    expect(await providers.moderationHooks.hide('not-an-id')).toBe(false);
  });

  test('"delete my data" removes the user\'s posts and their contact marks on other posts', async () => {
    add({ ownerId: 'u-gone' });
    const kept = add({ ownerId: 'u-kept', interestedIds: ['u-gone', 'u-x'] });
    await providers.deleteUserData('u-gone');
    expect(mockPosts.map((p) => p.ownerId)).toEqual(['u-kept']);
    expect(kept.interestedIds).toEqual(['u-x']);
    await providers.deleteUserData(''); // never an unfiltered delete
    expect(mockPosts).toHaveLength(1);
    expect(SkillPost).toBeDefined();
  });
});
