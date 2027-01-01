'use strict';

const { api, db, resetDatabase, createTeam, createUser, expectNoSecrets, closeDatabase } = require('./helpers');

let team;

beforeEach(async () => {
  await resetDatabase();
  team = await createTeam();
});
afterAll(closeDatabase);

// A valid body for creating each kind of record.
const bodies = {
  properties: () => ({ name: 'Harbor View Apartments' }),
  contacts: () => ({ name: 'Dana Whitfield', email: 'dana@example.test' }),
  deals: () => ({ title: 'Unit 4B lease', stage: 'inquiry', status: 'open' }),
  tasks: () => ({ title: 'Call about the lease', assignedUserId: team.agent.user.id }),
  activities: () => ({ type: 'call', summary: 'Left a voicemail' })
};
const singular = { properties: 'property', contacts: 'contact', deals: 'deal', tasks: 'task', activities: 'activity' };
const resources = Object.keys(bodies);

async function createAs(role, resource) {
  return api().post(`/api/${resource}`).set(team[role].auth).send(bodies[resource]());
}

describe('without a token', () => {
  test.each(resources)('GET /api/%s is refused', async (resource) => {
    const res = await api().get(`/api/${resource}`);
    expect(res.status).toBe(401);
  });

  test('a token signed with another secret is refused', async () => {
    const forged = require('jsonwebtoken').sign({ userId: team.admin.user.id }, 'some-other-secret-that-is-long-enough');
    const res = await api().get('/api/contacts').set({ Authorization: `Bearer ${forged}` });
    expect(res.status).toBe(401);
  });
});

describe('agents', () => {
  test.each(resources)('can read %s', async (resource) => {
    const res = await api().get(`/api/${resource}`).set(team.agent.auth);
    expect(res.status).toBe(200);
  });

  test.each(['contacts', 'deals', 'tasks', 'activities'])('can create and edit %s', async (resource) => {
    const created = await createAs('agent', resource);
    expect(created.status).toBe(201);

    const id = created.body[singular[resource]].id;
    const edited = await api().put(`/api/${resource}/${id}`).set(team.agent.auth).send(bodies[resource]());
    expect(edited.status).toBe(200);
  });

  test('cannot create, edit or delete a property', async () => {
    expect((await createAs('agent', 'properties')).status).toBe(403);

    const made = await createAs('manager', 'properties');
    const id = made.body.property.id;
    const edit = await api().put(`/api/properties/${id}`).set(team.agent.auth).send({ name: 'Renamed' });
    const del = await api().delete(`/api/properties/${id}`).set(team.agent.auth);

    expect(edit.status).toBe(403);
    expect(del.status).toBe(403);
    expect((await db.Property.findByPk(id)).name).toBe('Harbor View Apartments');
  });

  test.each(['contacts', 'deals', 'tasks', 'activities'])('cannot delete %s', async (resource) => {
    const created = await createAs('agent', resource);
    const id = created.body[singular[resource]].id;

    const res = await api().delete(`/api/${resource}/${id}`).set(team.agent.auth);
    expect(res.status).toBe(403);
  });

  test('an account still on the legacy "user" role behaves as an agent', async () => {
    const legacy = await createUser({ role: 'user' });

    const create = await api().post('/api/contacts').set(legacy.auth).send(bodies.contacts());
    const forbidden = await api().post('/api/properties').set(legacy.auth).send(bodies.properties());

    expect(create.status).toBe(201);
    expect(forbidden.status).toBe(403);
  });
});

describe('managers', () => {
  test.each(resources)('can create and delete %s', async (resource) => {
    const created = await createAs('manager', resource);
    expect(created.status).toBe(201);

    const id = created.body[singular[resource]].id;
    const res = await api().delete(`/api/${resource}/${id}`).set(team.manager.auth);
    expect(res.status).toBe(200);
  });
});

describe('secrets never leave through related records', () => {
  test('a task carries its assignee without password or reset data', async () => {
    // Give the assignee a live reset token, the worst thing that could leak.
    await api().post('/api/auth/forgot-password').send({ email: team.agent.user.email });

    const created = await createAs('manager', 'tasks');
    const id = created.body.task.id;
    const one = await api().get(`/api/tasks/${id}`).set(team.agent.auth);
    const list = await api().get('/api/tasks').set(team.agent.auth);
    const edited = await api().put(`/api/tasks/${id}`).set(team.agent.auth).send(bodies.tasks());

    for (const res of [created, one, list, edited]) {
      expect(res.status).toBeLessThan(300);
      expectNoSecrets(res.body);
    }
    expect(one.body.task.assignedUser).toEqual({
      id: team.agent.user.id,
      name: team.agent.user.name,
      email: team.agent.user.email
    });
  });
});
