/**
 * Sends an in-app notification through the dashboard module's notify() contract (docs/CONTRACTS.md §4).
 * dashboard/notify.js is a sanctioned cross-module import (eslint.config.mjs CONTRACT_FILES).
 * Never throws: a failed notification must not fail the request that triggered it.
 */
const { notify } = require('../dashboard/notify');

async function notifyUser(userId, payload) {
  if (!userId || !payload?.title) return null;
  try {
    return await notify(String(userId), payload);
  } catch {
    return null;
  }
}

module.exports = { notifyUser };
