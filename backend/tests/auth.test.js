'use strict';

const { api, db, PASSWORD, resetDatabase, createUser, expectNoSecrets, closeDatabase } = require('./helpers');

beforeEach(resetDatabase);
afterAll(closeDatabase);

describe('public sign-up', () => {
  test('does not exist: nobody can make their own account', async () => {
    const details = { name: 'New Person', email: 'new@example.test', password: 'a-long-enough-password' };
    for (const path of ['register', 'signup']) {
      expect((await api().post(`/api/auth/${path}`).send(details)).status).toBe(404);
    }
    // Adding people through the team list needs an admin, signed in.
    expect((await api().post('/api/users').send(details)).status).toBe(401);
    const { auth } = await createUser({ role: 'agent' });
    expect((await api().post('/api/users').set(auth).send(details)).status).toBe(403);
    expect(await db.User.count({ where: { email: details.email } })).toBe(0);
  });
});

describe('POST /api/auth/login', () => {
  test('signs in with the right password and returns no secrets', async () => {
    const { user } = await createUser();
    const res = await api().post('/api/auth/login').send({ email: user.email, password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe(user.id);
    expectNoSecrets(res.body);
  });

  test('refuses a wrong password', async () => {
    const { user } = await createUser();
    const res = await api().post('/api/auth/login').send({ email: user.email, password: 'not-the-password' });

    expect(res.status).toBe(401);
    expect(res.body.token).toBeUndefined();
  });

  test('refuses a deactivated account', async () => {
    const { user } = await createUser({ isActive: false });
    const res = await api().post('/api/auth/login').send({ email: user.email, password: PASSWORD });

    expect(res.status).toBe(401);
  });

  test('a token for a deactivated account stops working', async () => {
    const { user, auth } = await createUser();
    await user.update({ isActive: false });

    const res = await api().get('/api/contacts').set(auth);
    expect(res.status).toBe(401);
  });
});

describe('password reset', () => {
  test('stores only a hash of the token and never logs it', async () => {
    const { user } = await createUser();
    const log = jest.spyOn(console, 'log').mockImplementation(() => {});

    const res = await api().post('/api/auth/forgot-password').send({ email: user.email });
    const logged = log.mock.calls.flat().join(' ');
    log.mockRestore();

    expect(res.status).toBe(200);
    const token = res.body.resetToken; // only returned in development and test
    expect(token).toMatch(/^[0-9a-f]{64}$/);

    const stored = await db.User.scope('withSecrets').findByPk(user.id);
    expect(stored.passwordResetToken).toEqual(expect.any(String));
    expect(stored.passwordResetToken).not.toBe(token);
    expect(logged).not.toContain(token);
  });

  test('a token sets a new password once, then is dead', async () => {
    const { user } = await createUser();
    const { body } = await api().post('/api/auth/forgot-password').send({ email: user.email });
    const newPassword = 'a-brand-new-password';

    const first = await api().post('/api/auth/reset-password').send({ token: body.resetToken, password: newPassword });
    expect(first.status).toBe(200);

    const login = await api().post('/api/auth/login').send({ email: user.email, password: newPassword });
    expect(login.status).toBe(200);

    const again = await api().post('/api/auth/reset-password').send({ token: body.resetToken, password: 'yet-another-password' });
    expect(again.status).toBe(400);
  });

  test('answers the same way for an unknown email', async () => {
    const res = await api().post('/api/auth/forgot-password').send({ email: 'nobody@example.test' });

    expect(res.status).toBe(200);
    expect(res.body.resetToken).toBeUndefined();
  });

  test('refuses a made-up token', async () => {
    const res = await api().post('/api/auth/reset-password').send({ token: 'f'.repeat(64), password: 'a-brand-new-password' });

    expect(res.status).toBe(400);
  });
});

describe('removed and basic endpoints', () => {
  test('the old /api/setup endpoints are gone', async () => {
    const { auth } = await createUser({ role: 'admin' });

    for (const path of ['/api/setup/database', '/api/setup/create-admin', '/api/setup/test']) {
      const res = await api().post(path).set(auth);
      expect(res.status).toBe(404);
    }
  });

  test('/health reports the database', async () => {
    const res = await api().get('/health');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'OK', database: 'up' });
  });
});
