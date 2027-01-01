'use strict';

// Its own file, so the low limit and the counter it fills stay out of the
// other suites (each test file loads a fresh copy of the app).
process.env.AUTH_RATE_LIMIT_MAX = '3';
process.env.API_RATE_LIMIT_MAX = '13';

const { api, PASSWORD, resetDatabase, createUser, closeDatabase } = require('./helpers');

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

test('guesses at your current password are cut off too, for that account only', async () => {
  const [target, other] = [await createUser(), await createUser()];
  const change = (who, currentPassword) => api().put(`/api/users/${who.user.id}`).set(who.auth).send({ password: 'a-brand-new-one', currentPassword });

  for (let i = 0; i < 3; i += 1) expect((await change(target, `guess ${i}`)).status).toBe(400);
  expect((await change(target, PASSWORD)).status).toBe(429);
  // A name needs no password, so it is not held up; nor is anyone else.
  expect((await api().put(`/api/users/${target.user.id}`).set(target.auth).send({ name: 'Renamed' })).status).toBe(200);
  expect((await change(other, PASSWORD)).status).toBe(200);
});

test('the rest of the API has its own, higher limit; the health check has none', async () => {
  // The ten requests above count towards it too.
  for (let i = 0; i < 3; i += 1) expect((await api().get('/api/auth/me')).status).toBe(401);
  const blocked = await api().get('/api/auth/me');

  expect(blocked.status).toBe(429);
  expect(blocked.body.error).toMatch(/too many requests/i);
  expect((await api().get('/health')).status).toBe(200);
});
