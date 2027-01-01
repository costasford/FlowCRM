'use strict';

// Its own file, so the low limit and the counter it fills stay out of the
// other suites (each test file loads a fresh copy of the app).
process.env.AUTH_RATE_LIMIT_MAX = '3';

const { api, resetDatabase, closeDatabase } = require('./helpers');

beforeAll(resetDatabase);
afterAll(closeDatabase);

test('sign-in attempts are cut off after the limit', async () => {
  const attempt = () => api().post('/api/auth/login').send({ email: 'someone@example.test', password: 'a-wrong-guess' });

  for (let i = 0; i < 3; i += 1) {
    expect((await attempt()).status).toBe(401);
  }
  const blocked = await attempt();

  expect(blocked.status).toBe(429);
  expect(blocked.body.error).toMatch(/too many attempts/i);
});

test('the limit does not apply to the rest of the API', async () => {
  const res = await api().get('/health');
  expect(res.status).toBe(200);
});
