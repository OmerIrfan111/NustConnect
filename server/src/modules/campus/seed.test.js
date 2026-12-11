process.env.NODE_ENV = 'test';

const { Types } = require('mongoose');

const mockCreatedBills = [];
let mockDeletedFilter = null;

jest.mock('./models/Location', () => ({
  SAMPLE_LOCATIONS: [{ id: '1', name: 'Main Gate', category: 'gate', lat: 33.64, lng: 72.99, isSample: true }],
  countDocuments: async () => 5,
  insertMany: jest.fn(),
}));

jest.mock('./models/Guide', () => ({
  SAMPLE_GUIDES: [{ id: '1', title: 'Guide', section: 'first_week', summary: 's', body: 'b', isSample: true }],
  countDocuments: async () => 4,
  insertMany: jest.fn(),
}));

jest.mock('./models/Bill', () => ({
  deleteMany: async (filter) => {
    mockDeletedFilter = filter;
    return { deletedCount: 1 };
  },
  create: async (doc) => {
    mockCreatedBills.push(doc);
    return doc;
  },
}));

const seed = require('./seed');

beforeEach(() => {
  mockCreatedBills.length = 0;
  mockDeletedFilter = null;
});

describe('campus seed demo owner', () => {
  test('assigns the sample bill to the seeded demo student account', async () => {
    const demoId = new Types.ObjectId();
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});

    await seed({
      findDemoStudent: async () => ({ _id: demoId, name: 'Demo Student', verified: true }),
    });

    expect(mockDeletedFilter).toEqual({ isSample: true });
    expect(mockCreatedBills).toHaveLength(1);
    expect(mockCreatedBills[0].creatorId).toBe(String(demoId));
    expect(mockCreatedBills[0].creatorName).toBe('Demo Student');
    expect(mockCreatedBills[0].participants[0]).toMatchObject({
      userId: String(demoId),
      name: 'Demo Student',
      owedCents: 100000,
      paidCents: 100000,
    });
    expect(JSON.stringify(mockCreatedBills[0])).not.toContain('demo-ahmed-khan');
    logSpy.mockRestore();
  });

  test('warns and skips the sample bill when the demo student account does not exist yet', async () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});

    await seed({ findDemoStudent: async () => null });

    expect(mockCreatedBills).toHaveLength(0);
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('demo.student@students.nust.edu.pk'));
    warnSpy.mockRestore();
  });
});
