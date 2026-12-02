const { DEMO_USERS, demoPassword } = require('./seed');
const { ROLES } = require('./models/User');

describe('auth seed', () => {
  test('has exactly one demo account per role, all with unique emails', () => {
    expect(DEMO_USERS.map((u) => u.role).sort()).toEqual([...ROLES].sort());
    expect(new Set(DEMO_USERS.map((u) => u.email)).size).toBe(DEMO_USERS.length);
  });

  test('uses SEED_DEMO_PASSWORD when set', () => {
    expect(demoPassword({ SEED_DEMO_PASSWORD: 'Custom123', NODE_ENV: 'production' })).toBe('Custom123');
  });

  test('falls back to the documented dev password outside production', () => {
    expect(demoPassword({ NODE_ENV: 'development' })).toBe('Demo12345');
  });

  test('refuses to seed demo accounts in production without an explicit password', () => {
    expect(() => demoPassword({ NODE_ENV: 'production' })).toThrow(/SEED_DEMO_PASSWORD/);
  });
});
