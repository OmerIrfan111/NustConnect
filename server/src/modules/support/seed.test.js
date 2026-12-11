process.env.NODE_ENV = 'test';

const { Types } = require('mongoose');

const mockInsertedComplaints = [];
const mockInsertedHistory = [];

jest.mock('./models/Faq', () => ({
  countDocuments: async () => 4,
  insertMany: jest.fn(),
}));

jest.mock('./models/HelpBox', () => ({
  countDocuments: async () => 1,
  insertMany: jest.fn(),
}));

jest.mock('./models/Complaint', () => {
  const { Types: MockTypes } = require('mongoose');
  return {
    find: () => ({ lean: async () => [{ _id: new MockTypes.ObjectId() }] }),
    deleteMany: jest.fn(async () => ({ deletedCount: 1 })),
    insertMany: async (docs) => {
      const created = docs.map((d) => ({ _id: new MockTypes.ObjectId(), ...d }));
      mockInsertedComplaints.push(...created);
      return created;
    },
  };
});

jest.mock('./models/ComplaintHistory', () => ({
  deleteMany: jest.fn(async () => ({ deletedCount: 2 })),
  insertMany: async (docs) => {
    mockInsertedHistory.push(...docs);
    return docs;
  },
}));

const seed = require('./seed');

beforeEach(() => {
  mockInsertedComplaints.length = 0;
  mockInsertedHistory.length = 0;
});

describe('support seed demo owner', () => {
  test('assigns the sample complaint and initial history entry to the seeded demo student', async () => {
    const demoId = new Types.ObjectId();
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});

    await seed({
      findDemoStudent: async () => ({ _id: demoId, name: 'Demo Student' }),
    });

    expect(mockInsertedComplaints).toHaveLength(1);
    expect(mockInsertedComplaints[0]).toMatchObject({
      ownerId: String(demoId),
      ownerName: 'Demo Student',
      isSample: true,
    });
    expect(mockInsertedHistory[0]).toMatchObject({
      actorId: String(demoId),
      actorName: 'Demo Student',
      toStatus: 'submitted',
    });
    expect(JSON.stringify({ mockInsertedComplaints, mockInsertedHistory })).not.toContain('demo-ahmed-khan');
    logSpy.mockRestore();
  });

  test('warns and skips the sample complaint when the demo student account does not exist yet', async () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});

    await seed({ findDemoStudent: async () => null });

    expect(mockInsertedComplaints).toHaveLength(0);
    expect(mockInsertedHistory).toHaveLength(0);
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('demo.student@students.nust.edu.pk'));
    warnSpy.mockRestore();
  });
});
