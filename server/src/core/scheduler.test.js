const { runDueJobs, jobsOf, INTERVAL_MS } = require('./scheduler');
const { discoverModules } = require('./loader');

const NOW = new Date('2026-12-20T08:00:00Z');
const later = (ms) => new Date(NOW.getTime() + ms);

/** In-memory stand-in for the MongoDB store, with the same rules. */
function memoryStore() {
  const last = new Map();
  return {
    claim: async (key, now) => {
      if (last.get(key) && now - last.get(key) < INTERVAL_MS) return false;
      last.set(key, now);
      return true;
    },
    release: async (key) => last.delete(key),
  };
}
const registryOf = (...modules) => new Map(modules.map((m) => [m.slug, m]));

describe('daily jobs', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  test('run in order, with the registry, and at most once a day', async () => {
    const calls = [];
    const job = (name, order) => ({ name, order, run: async ({ registry }) => calls.push([name, registry.size]) });
    const registry = registryOf(
      { slug: 'b', dailyJobs: [job('second', 20)] },
      { slug: 'a', dailyJobs: [job('first', 10)] },
      { slug: 'c' },
    );
    const store = memoryStore();

    expect(await runDueJobs(registry, { now: NOW, store })).toEqual(['a:first', 'b:second']);
    expect(calls).toEqual([
      ['first', 3],
      ['second', 3],
    ]);
    expect(await runDueJobs(registry, { now: later(3600e3), store })).toEqual([]);
    expect(await runDueJobs(registry, { now: later(INTERVAL_MS), store })).toHaveLength(2);
  });

  test('a failing job does not stop the others and is tried again at the next check', async () => {
    let broken = true;
    const flaky = {
      name: 'flaky',
      order: 1,
      run: async () => {
        if (broken) throw new Error('mail is down');
      },
    };
    const registry = registryOf({ slug: 'a', dailyJobs: [flaky, { name: 'ok', order: 2, run: async () => {} }] });
    const store = memoryStore();

    expect(await runDueJobs(registry, { now: NOW, store })).toEqual(['a:ok']);
    broken = false;
    expect(await runDueJobs(registry, { now: later(3600e3), store })).toEqual(['a:flaky']);
  });

  test('the database being away is logged, not thrown', async () => {
    const run = jest.fn();
    const store = {
      claim: async () => {
        throw new Error('no connection');
      },
      release: async () => {},
    };
    expect(await runDueJobs(registryOf({ slug: 'a', dailyJobs: [{ name: 'x', run }] }), { now: NOW, store })).toEqual(
      [],
    );
    expect(run).not.toHaveBeenCalled();
  });

  test('the real modules send bill reminders before the email digest', () => {
    const registry = registryOf(...discoverModules().map((m) => m.manifest));
    const keys = jobsOf(registry).map((j) => j.key);
    expect(keys.indexOf('campus:bill-reminders')).toBeGreaterThanOrEqual(0);
    expect(keys.indexOf('dashboard:email-digest')).toBeGreaterThan(keys.indexOf('campus:bill-reminders'));
  }, 30000);
});
