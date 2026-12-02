/**
 * Session contract: client side (docs/CONTRACTS.md §2). Provided by the auth module.
 * Exported names and shapes are stable:
 *   <AuthProvider>            wraps the app (mounted by core)
 *   useAuth() → { user, isAuthenticated, login, logout, register }
 *   user = { id, name, email, role, verified, department, batch }
 *
 * The session is an httpOnly cookie set by the server, so on load the provider asks GET /api/auth/me.
 * Children render only after that check, so a page refresh never bounces a signed-in user to /login.
 * Dev: with VITE_DEV_FAKE_AUTH=true the demo user "Ahmed Khan" is signed in without calling the server.
 */
import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import http from '@core/api/http.js';
import PageLoading from '@core/pages/PageLoading.jsx';
import SessionUnavailable from './components/SessionUnavailable.jsx';

export const ROLES = ['student', 'alumni', 'moderator', 'admin'];

const env = import.meta.env;
const FAKE_AUTH = env.VITE_DEV_FAKE_AUTH === 'true';
const FAKE_ROLE = ROLES.includes(env.VITE_DEV_FAKE_ROLE) ? env.VITE_DEV_FAKE_ROLE : 'student';

export const DEMO_USER = Object.freeze({
  id: 'demo-ahmed-khan',
  name: 'Ahmed Khan',
  email: 'ahmed@students.nust.edu.pk',
  role: FAKE_ROLE,
  verified: true,
  department: 'SEECS',
  batch: '2023',
});

const AuthContext = createContext(null);

/** Back-off between retries of the session check when the server answers with anything but 401. */
export const SESSION_RETRY_MS = [1000, 3000, 8000];
/** Only 401 means "not signed in". 429, 5xx and network errors (status 0) say nothing about the session. */
const isSignedOut = (err) => err?.status === 401;

/**
 * `initialUser` (even `null`) skips the server check. Tests use it; leave it out in the real app.
 */
export function AuthProvider({ children, initialUser }) {
  const skipCheck = initialUser !== undefined || FAKE_AUTH;
  const [account, setAccount] = useState(initialUser !== undefined ? initialUser : FAKE_AUTH ? DEMO_USER : null);
  const [checking, setChecking] = useState(!skipCheck);
  const [unavailable, setUnavailable] = useState(null); // error message when the check keeps failing
  const [attemptKey, setAttemptKey] = useState(0);

  useEffect(() => {
    if (skipCheck) return undefined;
    let active = true;
    let timer;
    let attempt = 0;
    const check = () =>
      http
        .get('/auth/me')
        .then(({ data }) => {
          if (!active) return;
          setAccount(data.user);
          setChecking(false);
        })
        .catch((err) => {
          if (!active) return;
          if (isSignedOut(err)) {
            setAccount(null);
            setChecking(false);
          } else if (attempt < SESSION_RETRY_MS.length) {
            timer = setTimeout(check, SESSION_RETRY_MS[attempt++]);
          } else {
            // Don't treat a rate limit or an outage as "signed out": that would bounce a signed-in user to /login.
            setUnavailable(err?.message || 'The server did not answer.');
            setChecking(false);
          }
        });
    check();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [skipCheck, attemptKey]);

  const retry = useCallback(() => {
    setUnavailable(null);
    setChecking(true);
    setAttemptKey((k) => k + 1);
  }, []);

  const login = useCallback(async (email, password, remember = false) => {
    const { data } = await http.post('/auth/login', { email, password, remember });
    setAccount(data.user);
    return data.user;
  }, []);

  const register = useCallback(async (form) => {
    const { data } = await http.post('/auth/register', form);
    setAccount(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await http.post('/auth/logout');
    } finally {
      setAccount(null);
    }
  }, []);

  /** Re-reads the session from the server, for example right after the email link verified the account. */
  const refresh = useCallback(async () => {
    try {
      const { data } = await http.get('/auth/me');
      setAccount(data.user);
      return data.user;
    } catch (err) {
      if (!isSignedOut(err)) throw err; // a rate limit or outage keeps the current session
      setAccount(null);
      return null;
    }
  }, []);

  const user = account && account.verified ? account : null;
  const pendingUser = account && !account.verified ? account : null;

  const value = useMemo(
    () => ({ user, isAuthenticated: Boolean(user), pendingUser, login, logout, register, refresh, setUser: setAccount }),
    [user, pendingUser, login, logout, register, refresh],
  );

  let content = children;
  if (checking) content = createElement(PageLoading);
  else if (unavailable) content = createElement(SessionUnavailable, { message: unavailable, onRetry: retry });
  return createElement(AuthContext.Provider, { value }, content);
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth() must be used inside <AuthProvider>');
  return ctx;
}

export default useAuth;
