'use strict';

const bcrypt = require('bcryptjs');

const { api, db, PASSWORD, resetDatabase, createUser, createTeam, expectNoSecrets, closeDatabase } = require('./helpers');

let team;

beforeEach(async () => {
  await resetDatabase();
  team = await createTeam();
});
afterAll(closeDatabase);

const NEW_PASSWORD = 'a-brand-new-password';
const update = (who, id, body) => api().put(`/api/users/${id}`).set(who.auth).send(body);
const signIn = (email, password) => api().post('/api/auth/login').send({ email, password });
const bearer = (token) => ({ Authorization: `Bearer ${token}` });
const canRead = async (auth) => (await api().get('/api/contacts').set(auth)).status === 200;

describe('sessions end when access changes', () => {
  test('changing your password signs out your other sessions and keeps this one', async () => {
    const { user } = team.agent;
    const elsewhere = bearer((await signIn(user.email, PASSWORD)).body.token);
    expect(await canRead(elsewhere)).toBe(true);

    const res = await update(team.agent, user.id, { password: NEW_PASSWORD, currentPassword: PASSWORD });

    expect(res.status).toBe(200);
    expectNoSecrets(res.body);
    expect(await canRead(elsewhere)).toBe(false);
    expect(await canRead(team.agent.auth)).toBe(false);
    expect(await canRead(bearer(res.body.token))).toBe(true);
    expect(await canRead(bearer((await signIn(user.email, NEW_PASSWORD)).body.token))).toBe(true);
  });

  test('a name change signs nobody out and returns no token', async () => {
    const res = await update(team.agent, team.agent.user.id, { name: 'Renamed' });

    expect(res.body.token).toBeUndefined();
    expect(await canRead(team.agent.auth)).toBe(true);
  });

  test('a password set by an admin signs that person out, without giving the admin their token', async () => {
    const res = await update(team.admin, team.agent.user.id, { password: NEW_PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.token).toBeUndefined();
    expect(await canRead(team.agent.auth)).toBe(false);
    expect(await canRead(team.admin.auth)).toBe(true);
    expect((await signIn(team.agent.user.email, NEW_PASSWORD)).status).toBe(200);
  });

  test('a password reset signs out every session', async () => {
    const { email } = team.agent.user;
    const { body } = await api().post('/api/auth/forgot-password').send({ email });
    await api().post('/api/auth/reset-password').send({ token: body.resetToken, password: NEW_PASSWORD });

    expect(await canRead(team.agent.auth)).toBe(false);
  });

  test('sessions from before a deactivation stay dead after the account is switched back on', async () => {
    const { id, email } = team.agent.user;
    await api().put(`/api/users/${id}/deactivate`).set(team.admin.auth);
    expect(await canRead(team.agent.auth)).toBe(false);
    await api().put(`/api/users/${id}/activate`).set(team.admin.auth);

    expect(await canRead(team.agent.auth)).toBe(false);
    expect((await signIn(email, PASSWORD)).status).toBe(200);
  });
});

describe('an admin managing accounts', () => {
  test('can change a name, email and role together', async () => {
    const res = await update(team.admin, team.agent.user.id, { name: 'Promoted', email: 'Promoted@Example.test', role: 'manager' });

    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ name: 'Promoted', email: 'promoted@example.test', role: 'manager' });
  });

  test('a blank password in the edit form leaves the password alone', async () => {
    const res = await update(team.admin, team.agent.user.id, { name: 'Same Password', password: '' });

    expect(res.status).toBe(200);
    expect(await canRead(team.agent.auth)).toBe(true);
    expect((await signIn(team.agent.user.email, PASSWORD)).status).toBe(200);
  });

  test('cannot create an account without a password, or take an email in use', async () => {
    const create = (body) => api().post('/api/users').set(team.admin.auth).send(body);

    expect((await create({ name: 'No Password', email: 'nopass@example.test' })).status).toBe(400);
    expect((await create({ name: 'Copy', email: team.agent.user.email, password: NEW_PASSWORD })).status).toBe(409);
    expect((await update(team.admin, team.agent.user.id, { email: team.manager.user.email })).status).toBe(409);
  });

  test('a manager can look but not change, and a bad id is a 400', async () => {
    expect((await update(team.manager, team.agent.user.id, { name: 'Nope' })).status).toBe(403);
    expect((await api().put(`/api/users/${team.agent.user.id}/deactivate`).set(team.manager.auth)).status).toBe(403);
    expect((await update(team.admin, 'not-an-id', { name: 'x' })).status).toBe(400);
  });
});

describe('the rules for changing your own account', () => {
  test('hold when your own id is written in capitals', async () => {
    const id = team.admin.user.id.toUpperCase();

    expect((await update(team.admin, id, { password: NEW_PASSWORD })).status).toBe(400);
    expect((await api().put(`/api/users/${id}/deactivate`).set(team.admin.auth)).status).toBe(400);
    expect((await api().delete(`/api/users/${id}`).set(team.admin.auth)).status).toBe(400);
    await update(team.admin, id, { name: 'Still Admin', role: 'agent' });
    expect((await team.admin.user.reload()).role).toBe('admin');
  });

  test('a password of only spaces is refused, not quietly ignored', async () => {
    const spaces = ' '.repeat(10);
    expect((await update(team.agent, team.agent.user.id, { password: spaces, currentPassword: PASSWORD })).status).toBe(400);
    expect((await update(team.admin, team.agent.user.id, { password: spaces })).status).toBe(400);
    expect((await api().post('/api/users').set(team.admin.auth).send({ name: 'S', email: 's@example.test', role: 'agent', password: spaces })).status).toBe(400);
  });
});

describe('changes made at the same moment', () => {
  test('two admins cannot switch each other off', async () => {
    const other = await createUser({ role: 'admin' });
    const off = (who, whom) => api().put(`/api/users/${whom.user.id}/deactivate`).set(who.auth);

    const statuses = (await Promise.all([off(team.admin, other), off(other, team.admin)])).map((res) => res.status);

    // The loser is refused by whichever check it reaches first.
    expect(statuses.filter((status) => status === 200)).toHaveLength(1);
    expect(await db.User.count({ where: { role: 'admin', isActive: true } })).toBe(1);
  });

  test('an admin whose session ends half-way cannot finish what they started', async () => {
    const other = await createUser({ role: 'admin' });
    // The other admin's reset lands while this request is hashing the password.
    const hash = bcrypt.hash;
    jest.spyOn(bcrypt, 'hash').mockImplementationOnce(async (...args) => {
      expect((await update(other, team.admin.user.id, { password: NEW_PASSWORD })).status).toBe(200);
      return hash(...args);
    });
    expect((await update(team.admin, team.agent.user.id, { password: 'taken-over-by-me', role: 'admin' })).status).toBe(401);
    expect((await team.agent.user.reload()).role).toBe('agent');
  });

  test('a crowd of overlapping admin changes never blocks itself', async () => {
    const admins = [team.admin, await createUser({ role: 'admin' }), await createUser({ role: 'admin' })];
    const people = [team.agent, team.manager, ...admins];
    const requests = admins.flatMap((who) => people.filter((whom) => whom !== who)
      .flatMap((whom, i) => [{ name: `Name ${i}` }, { role: i % 2 ? 'admin' : 'manager' }].map((body) => update(who, whom.user.id, body))));
    const statuses = (await Promise.all(requests)).map((res) => res.status);

    expect(statuses.filter((status) => status >= 500)).toEqual([]);
    expect(await db.User.count({ where: { role: 'admin', isActive: true } })).toBeGreaterThan(0);
  });

  test("an admin's reset ends the session of someone changing their own password", async () => {
    const { user } = team.agent;
    const [own, reset] = await Promise.all([
      update(team.agent, user.id, { password: 'picked-by-the-person', currentPassword: PASSWORD }),
      update(team.admin, user.id, { password: NEW_PASSWORD })
    ]);

    expect(reset.status).toBe(200);
    if (own.status === 200) expect(await canRead(bearer(own.body.token))).toBe(false);
    expect((await signIn(user.email, NEW_PASSWORD)).status).toBe(200);
  });
});

describe('email addresses', () => {
  test('are kept as typed apart from capitals, and sign in the same way', async () => {
    const res = await api().post('/api/users').set(team.admin.auth)
      .send({ name: 'Dotted', email: 'First.Last+work@Gmail.com', password: NEW_PASSWORD });

    expect(res.body.user.email).toBe('first.last+work@gmail.com');
    expect((await signIn('first.last+work@gmail.com', NEW_PASSWORD)).status).toBe(200);
  });

  test('are not rewritten to another domain', async () => {
    await createUser({ email: 'boss@yandex.com' });
    expect((await signIn('Boss@yandex.com', PASSWORD)).status).toBe(200);
  });

  test("a contact's address keeps its dots", async () => {
    const res = await api().post('/api/contacts').set(team.agent.auth).send({ name: 'Dana', email: 'dana.w@gmail.com' });
    expect(res.body.contact.email).toBe('dana.w@gmail.com');
    expect((await db.Contact.findByPk(res.body.contact.id)).email).toBe('dana.w@gmail.com');
  });
});
