const express = require('express');
const cookieParser = require('cookie-parser');
const request = require('supertest');
const { apiLimiters, clientKey } = require('./limits');

describe('clientKey', () => {
  test('signed-in requests are keyed by a hash of the session cookie, never the raw token', () => {
    const key = clientKey({ cookies: { nc_token: 'secret.jwt.value' }, ip: '10.0.0.1' }, 'nc_token');
    expect(key).toMatch(/^s:[0-9a-f]{32}$/);
    expect(key).not.toContain('secret');
  });

  test('two sessions behind the same IP get different keys', () => {
    const a = clientKey({ cookies: { nc_token: 'a' }, ip: '10.0.0.1' }, 'nc_token');
    const b = clientKey({ cookies: { nc_token: 'b' }, ip: '10.0.0.1' }, 'nc_token');
    expect(a).not.toBe(b);
  });

  test('guests are keyed by IP', () => {
    expect(clientKey({ cookies: {}, ip: '10.0.0.1' }, 'nc_token')).toBe('ip:10.0.0.1');
  });
});

describe('apiLimiters', () => {
  const appWith = (limits) => {
    const app = express();
    app.use(cookieParser());
    app.use(...apiLimiters({ windowMs: 60000, ...limits }, 'nc_token'));
    app.get('/x', (req, res) => res.json({ ok: true }));
    return app;
  };

  test('each session has its own budget behind one IP', async () => {
    const app = appWith({ max: 2, ipMax: 100 });
    for (let i = 0; i < 2; i++) expect((await request(app).get('/x').set('Cookie', 'nc_token=a')).status).toBe(200);
    expect((await request(app).get('/x').set('Cookie', 'nc_token=a')).status).toBe(429);
    expect((await request(app).get('/x').set('Cookie', 'nc_token=b')).status).toBe(200);
  });

  test('the per-IP ceiling applies however many sessions are claimed', async () => {
    const app = appWith({ max: 100, ipMax: 3 });
    for (let i = 0; i < 3; i++) expect((await request(app).get('/x').set('Cookie', `nc_token=t${i}`)).status).toBe(200);
    const res = await request(app).get('/x').set('Cookie', 'nc_token=fresh');
    expect(res.status).toBe(429);
    expect(res.body.message).toMatch(/Too many requests/);
  });
});

describe('stripForwardedPorts (Azure App Service)', () => {
  const { stripForwardedPorts } = require('./app');
  const clean = (value) => {
    const req = { headers: { 'x-forwarded-for': value } };
    stripForwardedPorts(req, {}, () => {});
    return req.headers['x-forwarded-for'];
  };

  test('drops the port from IPv4 and bracketed IPv6, and leaves plain addresses alone', () => {
    expect(clean('203.0.113.7:51234')).toBe('203.0.113.7');
    expect(clean('[2001:db8::1]:443')).toBe('2001:db8::1');
    expect(clean('203.0.113.7, 10.0.0.1:80')).toBe('203.0.113.7, 10.0.0.1');
    expect(clean('2001:db8::1')).toBe('2001:db8::1');
  });
});
