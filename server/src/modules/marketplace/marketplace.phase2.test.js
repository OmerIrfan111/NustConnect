/** Marketplace Phase 2: edit listing, contact preference, FYP/ESE hardware fields, auto-archive. No database. */
const { validateItem, keptPhotos, normalizePhone, normalizeComponents, buildItemQuery } = require('./validation');

const VALID = {
  title: 'Arduino Starter Kit',
  description: 'Arduino Uno with sensors, used once.',
  category: 'fyp',
  condition: 'good',
  price: '2800',
};

describe('contact preference', () => {
  test('phone numbers are normalised; junk is refused', () => {
    expect(normalizePhone('0300 1234567')).toBe('0300-1234567');
    expect(normalizePhone('+92-300-1234567')).toBe('0300-1234567');
    expect(normalizePhone('12345')).toBe('');
  });

  test('phone and email need a value; in-app needs none and stores none', () => {
    expect(() => validateItem({ ...VALID, contactPreference: 'phone', contactValue: 'abc' })).toThrow(/mobile number/);
    expect(validateItem({ ...VALID, contactPreference: 'phone', contactValue: '03001234567' }).contactValue).toBe(
      '0300-1234567',
    );
    expect(() => validateItem({ ...VALID, contactPreference: 'email', contactValue: 'nope' })).toThrow(/valid email/);
    expect(validateItem({ ...VALID, contactPreference: 'in-app', contactValue: '03001234567' }).contactValue).toBe('');
    expect(() => validateItem({ ...VALID, contactPreference: 'pigeon' })).toThrow(/contact/);
  });
});

describe('FYP/ESE hardware fields', () => {
  test('components come from a list or text; capped and de-duplicated', () => {
    expect(normalizeComponents('Arduino Uno\nHC-05, arduino uno ,  ')).toEqual(['Arduino Uno', 'HC-05']);
    expect(normalizeComponents('["ESP32","L298N"]')).toEqual(['ESP32', 'L298N']);
    expect(normalizeComponents(Array.from({ length: 30 }, (_, i) => `part ${i}`))).toHaveLength(20);
  });

  test('stored for the fyp category, cleared for others, validated', () => {
    const fyp = validateItem({ ...VALID, projectType: 'fyp', hardwareCondition: 'working', components: 'ESP32' });
    expect(fyp).toMatchObject({ projectType: 'fyp', hardwareCondition: 'working', components: ['ESP32'] });
    const book = validateItem({ ...VALID, category: 'books', projectType: 'fyp', components: 'ESP32' });
    expect(book).toMatchObject({ projectType: '', hardwareCondition: '', components: [] });
    expect(() => validateItem({ ...VALID, hardwareCondition: 'exploded' })).toThrow(/hardware works/);
  });
});

describe('edit listing rules', () => {
  test('fields not sent keep their values', () => {
    const existing = { ...VALID, price: 2800, contactPreference: 'phone', contactValue: '0300-1234567', components: ['ESP32'] };
    const out = validateItem({ price: '2500' }, { existing });
    expect(out).toMatchObject({ title: VALID.title, price: 2500, contactValue: '0300-1234567', components: ['ESP32'] });
  });

  test('keepPhotos only keeps URLs the item already has', () => {
    const current = ['/uploads/marketplace/a.jpg', '/uploads/marketplace/b.jpg'];
    expect(keptPhotos({}, current)).toEqual(current);
    expect(keptPhotos({ keepPhotos: '["/uploads/marketplace/b.jpg","https://evil.example/x.jpg"]' }, current)).toEqual([
      '/uploads/marketplace/b.jpg',
    ]);
    expect(keptPhotos({ keepPhotos: '[]' }, current)).toEqual([]);
  });
});

describe('auto-archive in queries', () => {
  test('public lists hide stale listings; My listings and sold lists do not', () => {
    expect(buildItemQuery({}).filter.$and).toBeDefined();
    expect(buildItemQuery({ mine: 'true' }, { userId: 'u1' }).filter.$and).toBeUndefined();
    expect(buildItemQuery({ status: 'sold' }).filter.$and).toBeUndefined();
  });

  test('project type filter and component search', () => {
    const { filter } = buildItemQuery({ projectType: 'ese', q: 'esp32' });
    expect(filter.projectType).toBe('ese');
    expect(filter.$or.map((c) => Object.keys(c)[0])).toContain('components');
  });
});

// ---------------------------------------------------------------- API (models mocked in memory)
const mockDb = { items: [] };
const mockNotify = jest.fn(async () => null);
jest.mock('../dashboard/notify', () => ({ notify: (...a) => mockNotify(...a) }));
jest.mock('../../core/storage', () => ({
  saveUploads: async (files) => (files || []).map((f, i) => `/uploads/marketplace/new-${i}.jpg`),
  removeUpload: jest.fn(async () => undefined),
  discardFiles: async () => undefined,
}));
jest.mock('./models/Item', () => {
  const actual = jest.requireActual('./models/Item');
  const { Types } = require('mongoose');
  const { toPublic, archivesAt } = actual.schema.methods;
  const wrap = (doc) =>
    doc && {
      ...doc,
      archivesAt: () => archivesAt.call(doc),
      toPublic: (opts) => toPublic.call({ ...doc, archivesAt: () => archivesAt.call(doc) }, opts),
      save: async function save() {
        Object.assign(doc, { status: this.status, activeAt: this.activeAt });
      },
    };
  const byId = (id) => mockDb.items.find((r) => String(r._id) === String(id));
  const thenable = (get) => {
    const p = { select: () => p, then: (res, rej) => Promise.resolve(wrap(get())).then(res, rej) };
    return p;
  };
  return Object.assign(
    {
      find: () => ({ sort: () => ({ limit: async () => mockDb.items.map(wrap) }) }),
      countDocuments: async () => mockDb.items.length,
      findById: (id) => thenable(() => byId(id)),
      findByIdAndUpdate: (id, u) =>
        thenable(() => {
          const doc = byId(id);
          if (doc) Object.assign(doc, u.$set);
          return doc;
        }),
      create: async (data) => {
        const doc = { _id: new Types.ObjectId(), status: 'available', hidden: false, interestedIds: [], createdAt: new Date(), ...data };
        mockDb.items.push(doc);
        return wrap(doc);
      },
      updateOne: async (q, update) => {
        const doc = byId(q._id);
        if (!doc || doc.interestedIds.includes(q.interestedIds?.$ne)) return { modifiedCount: 0 };
        doc.interestedIds.push(update.$addToSet.interestedIds);
        return { modifiedCount: 1 };
      },
    },
    {
      CATEGORIES: actual.CATEGORIES,
      CONDITIONS: actual.CONDITIONS,
      STATUSES: actual.STATUSES,
      MAX_PRICE: actual.MAX_PRICE,
      CONTACTS: actual.CONTACTS,
      PROJECT_TYPES: actual.PROJECT_TYPES,
      HARDWARE_CONDITIONS: actual.HARDWARE_CONDITIONS,
      MAX_COMPONENTS: actual.MAX_COMPONENTS,
      ARCHIVE_DAYS: actual.ARCHIVE_DAYS,
    },
  );
});

describe('marketplace Phase 2 API', () => {
  const request = require('supertest');
  const express = require('express');
  const { errorHandler } = require('../../core/errors');
  const users = {
    seller: { id: 'u-seller', name: 'Sara Khan', role: 'student', verified: true },
    buyer: { id: 'u-buyer', name: 'Ali Raza', role: 'student', verified: true },
    other: { id: 'u-other', name: 'Hamza', role: 'student', verified: true },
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
  app.use('/api/marketplace', router);
  app.use(errorHandler);
  const as = (who) => ({
    get: (p) => request(app).get(p).set('x-test-user', who),
    post: (p, b) => request(app).post(p).set('x-test-user', who).send(b),
    patch: (p, b) => request(app).patch(p).set('x-test-user', who).send(b),
  });
  let id;

  beforeAll(async () => {
    const res = await as('seller').post('/api/marketplace/items', {
      ...VALID,
      projectType: 'fyp',
      hardwareCondition: 'working',
      components: 'Arduino Uno\nUltrasonic sensor',
      contactPreference: 'phone',
      contactValue: '0300 1234567',
    });
    expect(res.status).toBe(201);
    id = res.body.item.id;
    mockDb.items[0].photos = ['/uploads/marketplace/a.jpg', '/uploads/marketplace/b.jpg'];
  });

  test('the listing shows hardware details; the phone is hidden until the buyer contacts', async () => {
    const before = await as('buyer').get(`/api/marketplace/items/${id}`);
    expect(before.body.item.hardware).toEqual({
      projectType: 'fyp',
      components: ['Arduino Uno', 'Ultrasonic sensor'],
      condition: 'working',
    });
    expect(before.body.item.contactPreference).toBe('phone');
    expect(before.body.item.contact).toBeUndefined();
    expect(JSON.stringify(before.body)).not.toContain('1234567');

    const contacted = await as('buyer').post(`/api/marketplace/items/${id}/interest`);
    expect(contacted.body.contact).toBe('0300-1234567');
    const after = await as('buyer').get(`/api/marketplace/items/${id}`);
    expect(after.body.item.contact).toBe('0300-1234567');
    expect((await as('other').get(`/api/marketplace/items/${id}`)).body.item.contact).toBeUndefined();
    expect((await as('seller').get(`/api/marketplace/items/${id}`)).body.item.contact).toBe('0300-1234567');
  });

  test('only the seller can edit', async () => {
    const res = await as('buyer').patch(`/api/marketplace/items/${id}`, { price: 1 });
    expect(res.status).toBe(403);
  });

  test('edit: price drop notifies contacted buyers, removed photos are deleted, listing renewed', async () => {
    const storage = require('../../core/storage');
    mockNotify.mockClear();
    mockDb.items[0].activeAt = new Date('2026-01-01');
    const res = await as('seller').patch(`/api/marketplace/items/${id}`, {
      price: 2000,
      keepPhotos: JSON.stringify(['/uploads/marketplace/b.jpg']),
    });
    expect(res.status).toBe(200);
    expect(res.body.item).toMatchObject({ price: 2000, photos: ['/uploads/marketplace/b.jpg'], archived: false });
    expect(storage.removeUpload).toHaveBeenCalledWith('/uploads/marketplace/a.jpg');
    expect(mockNotify).toHaveBeenCalledTimes(1);
    expect(mockNotify.mock.calls[0][0]).toBe('u-buyer');
    expect(mockNotify.mock.calls[0][1].title).toMatch(/price drop/i);
  });

  test('bad edits are refused with field details', async () => {
    const res = await as('seller').patch(`/api/marketplace/items/${id}`, { contactPreference: 'email', contactValue: 'x' });
    expect(res.status).toBe(400);
    expect(res.body.details.contactValue).toBeDefined();
  });

  test('a stale listing shows as archived and the seller renews it', async () => {
    mockDb.items[0].activeAt = new Date(Date.now() - 61 * 86400000);
    expect((await as('seller').get(`/api/marketplace/items/${id}`)).body.item.archived).toBe(true);
    expect((await as('buyer').post(`/api/marketplace/items/${id}/renew`)).status).toBe(403);
    const renewed = await as('seller').post(`/api/marketplace/items/${id}/renew`);
    expect(renewed.status).toBe(200);
    expect(renewed.body.item.archived).toBe(false);
  });
});
