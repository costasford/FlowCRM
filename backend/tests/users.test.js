'use strict';

const { api, db, PASSWORD, resetDatabase, createTeam, createUser, expectNoSecrets, closeDatabase } = require('./helpers');

let team;

beforeEach(async () => {
  await resetDatabase();
  team = await createTeam();
});
afterAll(closeDatabase);

const newUser = { name: 'Hired Today', email: 'hired@example.test', password: 'a-long-enough-password' };

describe('user management', () => {
  test('agents cannot see the user list', async () => {
    const res = await api().get('/api/users').set(team.agent.auth);
    expect(res.status).toBe(403);
  });

  test('managers can see users, without secrets, but cannot create them', async () => {
    const list = await api().get('/api/users').set(team.manager.auth);
    const create = await api().post('/api/users').set(team.manager.auth).send(newUser);

    expect(list.status).toBe(200);
    expect(list.body.users).toHaveLength(3);
    expectNoSecrets(list.body);
    expect(create.status).toBe(403);
  });

  test('admins can create a user with a chosen role', async () => {
    const res = await api().post('/api/users').set(team.admin.auth).send({ ...newUser, role: 'manager' });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('manager');
    expectNoSecrets(res.body);
  });

  test('a made-up role is rejected', async () => {
    const res = await api().post('/api/users').set(team.admin.auth).send({ ...newUser, role: 'superuser' });
    expect(res.status).toBe(400);
  });

  test('admins can deactivate someone else, but not themselves', async () => {
    const other = await api().put(`/api/users/${team.agent.user.id}/deactivate`).set(team.admin.auth);
    const self = await api().put(`/api/users/${team.admin.user.id}/deactivate`).set(team.admin.auth);

    expect(other.status).toBe(200);
    expect(self.status).toBe(400);
  });
});

describe('changing your own account', () => {
  const selfUpdate = (who, body) => api().put(`/api/users/${who.user.id}`).set(who.auth).send(body);
  const canLogIn = async (email, password) =>
    (await api().post('/api/auth/login').send({ email, password })).status === 200;

  test('a name change needs nothing extra', async () => {
    const res = await selfUpdate(team.agent, { name: 'Renamed Agent' });

    expect(res.status).toBe(200);
    expect(res.body.user.name).toBe('Renamed Agent');
    expectNoSecrets(res.body);
  });

  test('a new password is refused without the current one', async () => {
    const missing = await selfUpdate(team.agent, { password: 'a-brand-new-password' });
    const wrong = await selfUpdate(team.agent, { password: 'a-brand-new-password', currentPassword: 'a-wrong-guess' });

    expect(missing.status).toBe(400);
    expect(wrong.status).toBe(400);
    expect(await canLogIn(team.agent.user.email, PASSWORD)).toBe(true);
  });

  test('a new password works with the current one', async () => {
    const res = await selfUpdate(team.agent, { password: 'a-brand-new-password', currentPassword: PASSWORD });

    expect(res.status).toBe(200);
    expect(await canLogIn(team.agent.user.email, 'a-brand-new-password')).toBe(true);
    expect(await canLogIn(team.agent.user.email, PASSWORD)).toBe(false);
  });

  test('a new email also needs the current password', async () => {
    const refused = await selfUpdate(team.agent, { email: 'moved@example.test' });
    const allowed = await selfUpdate(team.agent, { email: 'moved@example.test', currentPassword: PASSWORD });

    expect(refused.status).toBe(400);
    expect(allowed.status).toBe(200);
  });

  test('nobody can raise their own role or edit someone else', async () => {
    const promote = await selfUpdate(team.agent, { role: 'admin' });
    const other = await api().put(`/api/users/${team.admin.user.id}`).set(team.agent.auth).send({ name: 'Hacked' });

    expect(promote.status).toBe(200); // the role field is dropped, not applied
    expect((await db.User.findByPk(team.agent.user.id)).role).toBe('agent');
    expect(other.status).toBe(403);
  });

  test('the public demo account cannot change its name, email or password', async () => {
    const demo = await createUser({ email: process.env.DEMO_ACCOUNT_EMAIL });

    expect((await selfUpdate(demo, { name: 'Something rude' })).status).toBe(403);

    const password = await selfUpdate(demo, { password: 'a-brand-new-password', currentPassword: PASSWORD });
    const email = await selfUpdate(demo, { email: 'taken-over@example.test', currentPassword: PASSWORD });

    expect(password.status).toBe(403);
    expect(email.status).toBe(403);
    expect(await canLogIn(process.env.DEMO_ACCOUNT_EMAIL, PASSWORD)).toBe(true);
  });
});
