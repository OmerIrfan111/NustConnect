process.env.NODE_ENV = 'test';

const {
  parseDeadline,
  isValidApplyLink,
  validateOpportunity,
  buildOpportunityFilter,
} = require('./validation');
const { buildSampleOpportunities } = require('./seed');

const FIXED_NOW = new Date('2026-12-10T10:00:00+05:00').getTime();

describe('parseDeadline & isValidApplyLink', () => {
  test('plain YYYY-MM-DD dates resolve to end-of-day Pakistan time', () => {
    const d = parseDeadline('2026-12-25');
    expect(d).toBeInstanceOf(Date);
    expect(d.toISOString()).toBe(new Date('2026-12-25T23:59:59+05:00').toISOString());
    expect(parseDeadline('')).toBeNull();
    expect(parseDeadline('not-a-date')).toBeNull();
  });

  test('accepts http(s) and mailto links, rejects unsafe or broken links', () => {
    expect(isValidApplyLink('https://systemsltd.com/careers')).toBe(true);
    expect(isValidApplyLink('http://nstp.pk/apply')).toBe(true);
    expect(isValidApplyLink('mailto:hr@nustconnect.local')).toBe(true);
    expect(isValidApplyLink('javascript:alert(1)')).toBe(false);
    expect(isValidApplyLink('data:text/html,hi')).toBe(false);
    expect(isValidApplyLink('not a url')).toBe(false);
    expect(isValidApplyLink('')).toBe(false);
  });
});

describe('validateOpportunity', () => {
  const valid = {
    type: 'internship',
    title: 'Software Engineering Intern',
    organization: 'Systems Limited',
    location: 'Islamabad',
    description: 'Paid 10-week summer internship working on React and Node.js applications.',
    deadline: '2026-12-25',
    applyLink: 'https://www.systemsltd.com/careers',
  };

  test('accepts a valid opportunity with a future deadline', () => {
    const out = validateOpportunity(valid, { now: FIXED_NOW });
    expect(out).toMatchObject({
      type: 'internship',
      title: 'Software Engineering Intern',
      organization: 'Systems Limited',
      location: 'Islamabad',
      applyLink: 'https://www.systemsltd.com/careers',
    });
    expect(out.deadline).toBeInstanceOf(Date);
  });

  test('reports every invalid field and rejects past deadlines on create', () => {
    try {
      validateOpportunity(
        {
          type: 'gig',
          title: 'Hi',
          organization: 'X',
          location: 'Y',
          description: 'Too short',
          deadline: '2026-12-01',
          applyLink: 'javascript:alert(1)',
        },
        { now: FIXED_NOW },
      );
      throw new Error('should have thrown');
    } catch (err) {
      expect(err.status).toBe(400);
      expect(Object.keys(err.details).sort()).toEqual([
        'applyLink',
        'deadline',
        'description',
        'location',
        'organization',
        'title',
        'type',
      ]);
    }
  });

  test('partial update validates only provided fields and refuses empty updates', () => {
    expect(validateOpportunity({ title: 'Updated Intern Role' }, { partial: true, now: FIXED_NOW })).toEqual({
      title: 'Updated Intern Role',
    });
    expect(() => validateOpportunity({ title: 'x' }, { partial: true, now: FIXED_NOW })).toThrow(/title/i);
    expect(() => validateOpportunity({}, { partial: true, now: FIXED_NOW })).toThrow(/Nothing to update/);
  });
});

describe('buildOpportunityFilter', () => {
  const now = new Date(FIXED_NOW);

  test('defaults to visible items (including past deadlines so they show as Closed)', () => {
    expect(buildOpportunityFilter({}, { now })).toEqual({ hidden: { $ne: true } });
    expect(buildOpportunityFilter({}, { staff: true, now })).toEqual({});
  });

  test('combines type, open=true, mine=true and escaped text search', () => {
    const f = buildOpportunityFilter(
      { type: 'referral', open: 'true', mine: 'true', q: 'C++ (Systems)' },
      { userId: 'u-ali', now },
    );
    expect(f).toMatchObject({
      hidden: { $ne: true },
      type: 'referral',
      deadline: { $gte: now },
      postedById: 'u-ali',
    });
    expect(f.$or).toHaveLength(4);
    expect(f.$or[0].title).toEqual({ $regex: 'C\\+\\+ \\(Systems\\)', $options: 'i' });
  });

  test('ignores unknown types', () => {
    expect(buildOpportunityFilter({ type: 'freelance' }, { now })).toEqual({ hidden: { $ne: true } });
  });
});

describe('buildSampleOpportunities', () => {
  test('seeds 5 future-deadline opportunities and 1 past-deadline opportunity across all types', () => {
    const sample = buildSampleOpportunities(FIXED_NOW);
    expect(sample).toHaveLength(6);
    const open = sample.filter((o) => o.deadline.getTime() > FIXED_NOW);
    const closed = sample.filter((o) => o.deadline.getTime() < FIXED_NOW);
    expect(open).toHaveLength(5);
    expect(closed).toHaveLength(1);
    expect(new Set(sample.map((o) => o.type))).toEqual(new Set(['internship', 'job', 'referral']));
  });
});

// ---------------------------------------------------------------- routes & contracts (in-memory mocked models)
const mockOpportunities = [];

jest.mock('./models/Entity', () => ({
  TYPES: ['teacher', 'cafe', 'hostel', 'mess', 'school'],
  find: () => ({ sort: () => ({ limit: () => ({ lean: async () => [] }) }) }),
}));
jest.mock('./models/Review', () => ({
  find: () => ({ sort: () => ({ limit: () => ({ lean: async () => [] }) }) }),
  countDocuments: async () => 0,
  updateOne: async () => ({ matchedCount: 0 }),
  updateMany: async () => ({ matchedCount: 0 }),
  deleteMany: async () => ({ deletedCount: 0 }),
}));
jest.mock('./models/Opportunity', () => {
  const { Types } = require('mongoose');
  const OPPORTUNITY_TYPES = ['internship', 'job', 'referral'];

  const matches = (doc, filter = {}) =>
    Object.entries(filter).every(([key, cond]) => {
      if (key === '$or') return cond.some((sub) => matches(doc, sub));
      const val = doc[key];
      if (cond && typeof cond === 'object' && !(cond instanceof Date)) {
        if ('$ne' in cond) return val !== cond.$ne;
        if ('$gte' in cond) return new Date(val).getTime() >= new Date(cond.$gte).getTime();
        if ('$regex' in cond) return new RegExp(cond.$regex, cond.$options).test(String(val ?? ''));
      }
      return val === cond;
    });

  const wrap = (doc) =>
    doc && {
      ...doc,
      toPublic: (viewerId, now = Date.now()) => {
        const deadlineDate = new Date(doc.deadline);
        const closed = deadlineDate.getTime() < now;
        return {
          id: String(doc._id),
          type: doc.type,
          title: doc.title,
          organization: doc.organization,
          description: doc.description,
          location: doc.location,
          deadline: deadlineDate.toISOString(),
          closed,
          status: closed ? 'closed' : 'open',
          applyLink: doc.applyLink,
          postedByName: doc.postedByName,
          postedBy: {
            name: doc.postedByName,
            role: doc.postedByRole || 'student',
            verified: Boolean(doc.postedByVerified),
          },
          mine: Boolean(viewerId && doc.postedById === viewerId),
          hidden: Boolean(doc.hidden),
          isSample: Boolean(doc.isSample),
          createdAt: doc.createdAt,
        };
      },
    };

  const byId = (id) => mockOpportunities.find((o) => String(o._id) === String(id));
  const queryRows = (filter) => mockOpportunities.filter((o) => matches(o, filter));

  const chainable = (list) => {
    let items = [...list];
    const chain = {
      sort: (spec = {}) => {
        const entries = Object.entries(spec);
        items.sort((a, b) => {
          for (const [field, dir] of entries) {
            const av = a[field] instanceof Date ? a[field].getTime() : a[field];
            const bv = b[field] instanceof Date ? b[field].getTime() : b[field];
            if (av !== bv) return av > bv ? dir : -dir;
          }
          return 0;
        });
        return chain;
      },
      limit: (n) => {
        items = items.slice(0, n);
        return chain;
      },
      lean: async () => items,
      then: (res, rej) => Promise.resolve(items.map(wrap)).then(res, rej),
    };
    return chain;
  };

  return {
    OPPORTUNITY_TYPES,
    MAX_OPEN_PER_USER: 20,
    find: (filter) => chainable(queryRows(filter)),
    countDocuments: async (filter) => queryRows(filter).length,
    findById: async (id) => wrap(byId(id)) || null,
    create: async (data) => {
      const doc = {
        _id: new Types.ObjectId(),
        hidden: false,
        isSample: false,
        createdAt: new Date(),
        ...data,
      };
      mockOpportunities.push(doc);
      return wrap(doc);
    },
    findByIdAndUpdate: async (id, patch) => {
      const doc = byId(id);
      if (!doc) return null;
      Object.assign(doc, patch.$set || patch);
      return wrap(doc);
    },
    updateOne: async (q, update) => {
      const doc = byId(q._id);
      if (!doc) return { matchedCount: 0, modifiedCount: 0 };
      if (update.$set) Object.assign(doc, update.$set);
      return { matchedCount: 1, modifiedCount: 1 };
    },
    deleteOne: async (q) => {
      const idx = mockOpportunities.findIndex((o) => String(o._id) === String(q._id));
      if (idx >= 0) mockOpportunities.splice(idx, 1);
      return { deletedCount: idx >= 0 ? 1 : 0 };
    },
    deleteMany: async (q) => {
      const keep = mockOpportunities.filter((o) => !matches(o, q));
      const deletedCount = mockOpportunities.length - keep.length;
      mockOpportunities.length = 0;
      mockOpportunities.push(...keep);
      return { deletedCount };
    },
  };
});

describe('Opportunities API (/api/reviews/opportunities)', () => {
  const request = require('supertest');
  const express = require('express');
  const { Types } = require('mongoose');
  const { errorHandler } = require('../../core/errors');

  const users = {
    poster: { id: 'u-poster', name: 'Ali Abdullah', role: 'student', verified: true },
    other: { id: 'u-other', name: 'Sara Khan', role: 'student', verified: true },
    mod: { id: 'u-mod', name: 'Mod User', role: 'moderator', verified: true },
    admin: { id: 'u-admin', name: 'Admin User', role: 'admin', verified: true },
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

  const BASE = '/api/reviews/opportunities';
  const as = (who) => ({
    get: (p) => request(app).get(p).set('x-test-user', who),
    post: (p, b) => request(app).post(p).set('x-test-user', who).send(b),
    patch: (p, b) => request(app).patch(p).set('x-test-user', who).send(b),
    del: (p) => request(app).delete(p).set('x-test-user', who),
  });

  const futureDate = (days) => new Date(Date.now() + days * 86400000).toISOString();
  const payload = {
    type: 'internship',
    title: 'Backend Engineering Intern',
    organization: 'Systems Limited',
    location: 'Islamabad',
    description: 'Summer internship building Node.js and MongoDB microservices.',
    deadline: futureDate(10),
    applyLink: 'https://www.systemsltd.com/careers',
  };

  let createdId;

  beforeAll(() => {
    mockOpportunities.length = 0;
  });

  test('guests receive 401 on opportunities routes', async () => {
    expect((await request(app).get(BASE)).status).toBe(401);
    expect((await request(app).post(BASE).send(payload)).status).toBe(401);
  });

  test('create: uses signed-in user as poster and ignores spoofed fields', async () => {
    const res = await as('poster').post(BASE, {
      ...payload,
      postedById: 'spoofed',
      postedByName: 'Spoofed',
      hidden: true,
      isSample: true,
    });
    expect(res.status).toBe(201);
    createdId = res.body.opportunity.id;
    expect(res.body.canManage).toBe(true);
    expect(res.body.opportunity).toMatchObject({
      title: 'Backend Engineering Intern',
      postedByName: 'Ali Abdullah',
      mine: true,
      closed: false,
      status: 'open',
      hidden: false,
      isSample: false,
    });
    expect(res.body.opportunity.postedById).toBeUndefined();
    expect(mockOpportunities[0].postedById).toBe('u-poster');
  });

  test('list: marks past-deadline items Closed by default and hides them when open=true', async () => {
    await as('other').post(BASE, {
      type: 'referral',
      title: 'Data Analyst Referral',
      organization: 'Jazz',
      location: 'Islamabad',
      description: 'Alumni referral for final-year analytics students with SQL experience.',
      deadline: futureDate(4),
      applyLink: 'mailto:referral@nustconnect.local',
    });
    mockOpportunities.push({
      _id: new Types.ObjectId(),
      type: 'job',
      title: 'Past Graduate Engineer Role',
      organization: 'NSTP Lab',
      location: 'NUST H-12',
      description: 'Applications for this cohort closed last week.',
      deadline: new Date(Date.now() - 3 * 86400000),
      applyLink: 'https://nstp.pk',
      postedById: 'u-other',
      postedByName: 'Sara Khan',
      hidden: false,
      createdAt: new Date(),
    });

    const all = await as('other').get(BASE);
    expect(all.status).toBe(200);
    expect(all.body.total).toBe(3);
    // Soonest open deadline first, closed item last with closed: true
    expect(all.body.opportunities.map((o) => [o.title, o.closed])).toEqual([
      ['Data Analyst Referral', false],
      ['Backend Engineering Intern', false],
      ['Past Graduate Engineer Role', true],
    ]);

    const openOnly = await as('other').get(`${BASE}?open=true`);
    expect(openOnly.body.opportunities.map((o) => o.title)).toEqual([
      'Data Analyst Referral',
      'Backend Engineering Intern',
    ]);

    const byType = await as('other').get(`${BASE}?type=referral`);
    expect(byType.body.opportunities.map((o) => o.title)).toEqual(['Data Analyst Referral']);

    const bySearch = await as('other').get(`${BASE}?q=Systems`);
    expect(bySearch.body.opportunities.map((o) => o.title)).toEqual(['Backend Engineering Intern']);

    const mine = await as('poster').get(`${BASE}?mine=true`);
    expect(mine.body.opportunities.map((o) => o.id)).toEqual([createdId]);
  });

  test('get one: returns canManage accurately and 404s on unknown IDs', async () => {
    expect((await as('other').get(`${BASE}/${createdId}`)).body.canManage).toBe(false);
    expect((await as('poster').get(`${BASE}/${createdId}`)).body.canManage).toBe(true);
    expect((await as('mod').get(`${BASE}/${createdId}`)).body.canManage).toBe(true);
    expect((await as('other').get(`${BASE}/not-an-object-id`)).status).toBe(404);
    expect((await as('other').get(`${BASE}/${'f'.repeat(24)}`)).status).toBe(404);
  });

  test('edit: allowed for poster and staff, 403 for other students', async () => {
    expect((await as('other').patch(`${BASE}/${createdId}`, { title: 'Hijacked' })).status).toBe(403);

    const byPoster = await as('poster').patch(`${BASE}/${createdId}`, {
      title: 'Senior Backend Intern',
      postedById: 'u-other',
      hidden: true,
    });
    expect(byPoster.status).toBe(200);
    expect(byPoster.body.opportunity.title).toBe('Senior Backend Intern');
    expect(mockOpportunities[0]).toMatchObject({ postedById: 'u-poster', hidden: false });

    const byMod = await as('mod').patch(`${BASE}/${createdId}`, { location: 'Islamabad · Hybrid' });
    expect(byMod.status).toBe(200);
    expect(byMod.body.opportunity.location).toBe('Islamabad · Hybrid');
  });

  test('hidden opportunity is 404 and omitted from list for students, but visible to staff', async () => {
    mockOpportunities[0].hidden = true;
    expect((await as('other').get(`${BASE}/${createdId}`)).status).toBe(404);
    expect((await as('other').get(BASE)).body.opportunities.map((o) => o.id)).not.toContain(createdId);
    expect((await as('mod').get(`${BASE}/${createdId}`)).status).toBe(200);
    expect((await as('mod').get(BASE)).body.opportunities.map((o) => o.id)).toContain(createdId);
    mockOpportunities[0].hidden = false;
  });

  test('anti-spam: caps non-staff users at 20 active opportunities', async () => {
    for (let i = 0; i < 19; i++) {
      await as('poster').post(BASE, { ...payload, title: `Extra Opportunity ${i}` });
    }
    const blocked = await as('poster').post(BASE, { ...payload, title: 'One Too Many' });
    expect(blocked.status).toBe(409);
    expect(blocked.body.message).toMatch(/20/);
    mockOpportunities.splice(
      0,
      mockOpportunities.length,
      ...mockOpportunities.filter((o) => !o.title.startsWith('Extra Opportunity')),
    );
  });

  test('delete: allowed for poster and staff, 403 for other students', async () => {
    expect((await as('other').del(`${BASE}/${createdId}`)).status).toBe(403);
    expect((await as('poster').del(`${BASE}/${createdId}`)).status).toBe(204);
    expect((await as('poster').get(`${BASE}/${createdId}`)).status).toBe(404);

    const second = (await as('poster').post(BASE, payload)).body.opportunity.id;
    expect((await as('admin').del(`${BASE}/${second}`)).status).toBe(204);
  });
});

describe('Opportunities in module contracts (providers.js)', () => {
  const providers = require('./providers');
  const { Types } = require('mongoose');

  beforeEach(() => {
    mockOpportunities.length = 0;
  });

  const addOpp = (over = {}) => {
    const doc = {
      _id: new Types.ObjectId(),
      type: 'internship',
      title: 'Frontend Engineering Intern',
      organization: 'SadaPay Tech',
      location: 'Remote',
      description: 'Build accessible React UI components.',
      deadline: new Date(Date.now() + 7 * 86400000),
      applyLink: 'https://sadapay.pk/careers',
      postedById: 'u-poster',
      postedByName: 'Ali Abdullah',
      hidden: false,
      createdAt: new Date(),
      ...over,
    };
    mockOpportunities.push(doc);
    return doc;
  };

  test('searchProvider finds open visible opportunities with type "opportunity"', async () => {
    const openHit = addOpp({});
    addOpp({ title: 'Frontend Hidden Role', hidden: true });
    addOpp({ title: 'Frontend Closed Role', deadline: new Date(Date.now() - 86400000) });

    const results = await providers.searchProvider('Frontend', { limit: 10 });
    expect(results).toEqual([
      {
        id: String(openHit._id),
        title: 'Frontend Engineering Intern',
        snippet: expect.stringContaining('SadaPay Tech · Internship'),
        type: 'opportunity',
        url: `/opportunities/${openHit._id}`,
      },
    ]);
  });

  test('searchProvider("", { type: "opportunity" }) feeds the Dashboard recommended opportunities widget', async () => {
    const later = addOpp({ title: 'Later Role', deadline: new Date(Date.now() + 14 * 86400000) });
    const sooner = addOpp({ title: 'Sooner Role', deadline: new Date(Date.now() + 3 * 86400000) });
    addOpp({ title: 'Expired Role', deadline: new Date(Date.now() - 86400000) });

    const recommended = await providers.searchProvider('', { limit: 10, type: 'opportunity' });
    expect(recommended.map((r) => r.id)).toEqual([String(sooner._id), String(later._id)]);
    expect(recommended.every((r) => r.type === 'opportunity' && r.url.startsWith('/opportunities/'))).toBe(true);
    expect(await providers.searchProvider('', {})).toEqual([]);
  });

  test('summaryProvider reports open opportunities count and user activity', async () => {
    const mine = addOpp({ postedById: 'u-ali', title: 'ML Intern', organization: 'NCAI' });
    addOpp({ postedById: 'u-other', title: 'QA Intern' });
    addOpp({ postedById: 'u-other', title: 'Expired Intern', deadline: new Date(Date.now() - 86400000) });

    const allScope = await providers.summaryProvider(null, { scope: 'all' });
    expect(allScope.stat).toEqual({ label: 'Open Opportunities', value: 2 });
    expect(allScope.opportunitiesCount).toBe(2);

    const userScope = await providers.summaryProvider('u-ali');
    expect(userScope.stat).toEqual({ label: 'Open Opportunities', value: 2 });
    expect(userScope.recent).toEqual([
      expect.objectContaining({
        text: expect.stringContaining('ML Intern (NCAI)'),
        url: `/opportunities/${mine._id}`,
      }),
    ]);
  });

  test('moderationHooks hides and restores opportunities and registers "opportunity" targetType', async () => {
    const opp = addOpp({});
    expect(providers.moderationHooks.targetTypes).toContain('opportunity');
    expect(await providers.moderationHooks.hide(String(opp._id))).toBe(true);
    expect(opp.hidden).toBe(true);
    expect(await providers.moderationHooks.restore(String(opp._id))).toBe(true);
    expect(opp.hidden).toBe(false);
    expect(await providers.moderationHooks.hide(String(new Types.ObjectId()))).toBe(false);
    expect(await providers.moderationHooks.hide('bad-id')).toBe(false);
  });

  test('deleteUserData deletes only the specified user opportunities', async () => {
    addOpp({ postedById: 'u-delete' });
    addOpp({ postedById: 'u-keep' });
    await providers.deleteUserData('u-delete');
    expect(mockOpportunities.map((o) => o.postedById)).toEqual(['u-keep']);
    await providers.deleteUserData('');
    expect(mockOpportunities).toHaveLength(1);
  });
});
