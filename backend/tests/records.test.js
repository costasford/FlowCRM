'use strict';

// How the everyday records behave: the things a person does from the forms.

const { api, db, resetDatabase, createTeam, closeDatabase } = require('./helpers');

let team;

beforeEach(async () => {
  await resetDatabase();
  team = await createTeam();
});
afterAll(closeDatabase);

const as = (who) => ({
  post: (path, body) => api().post(`/api${path}`).set(who.auth).send(body),
  put: (path, body) => api().put(`/api${path}`).set(who.auth).send(body),
  get: (path) => api().get(`/api${path}`).set(who.auth)
});

describe('tasks', () => {
  test('a form with only a title creates a task for the person who filled it in', async () => {
    // What the New Task form sends when the optional fields are left empty.
    const res = await as(team.agent).post('/tasks', { title: 'Call the plumber', description: '', priority: 'medium', dueDate: '' });

    expect(res.status).toBe(201);
    expect(res.body.task.assignedUserId).toBe(team.agent.user.id);
    expect(res.body.task.dueDate).toBeNull();
    expect(res.body.task.status).toBe('pending');
  });

  test('an agent cannot give a task to someone else, a manager can', async () => {
    const body = { title: 'Inspect unit 2A', assignedUserId: team.admin.user.id };

    const agent = await as(team.agent).post('/tasks', body);
    const manager = await as(team.manager).post('/tasks', body);

    expect(agent.status).toBe(403);
    expect(manager.status).toBe(201);
    expect(manager.body.task.assignedUserId).toBe(team.admin.user.id);
  });

  test('an agent can edit a task a manager assigned to them without losing it', async () => {
    const made = await as(team.manager).post('/tasks', { title: 'Old title', assignedUserId: team.agent.user.id });
    const res = await as(team.agent).put(`/tasks/${made.body.task.id}`, { title: 'New title' });

    expect(res.status).toBe(200);
    expect(res.body.task.title).toBe('New title');
    expect(res.body.task.assignedUserId).toBe(team.agent.user.id);
  });

  test('the list puts urgent work first', async () => {
    for (const priority of ['low', 'urgent', 'medium', 'high']) {
      await as(team.agent).post('/tasks', { title: `${priority} task`, priority });
    }
    const res = await as(team.agent).get('/tasks');

    expect(res.body.tasks.map((task) => task.priority)).toEqual(['urgent', 'high', 'medium', 'low']);
  });

  test('editing a completed task without mentioning status keeps it completed', async () => {
    const made = await as(team.agent).post('/tasks', { title: 'Send the lease' });
    const id = made.body.task.id;
    await as(team.agent).put(`/tasks/${id}/complete`);

    const res = await as(team.agent).put(`/tasks/${id}`, { title: 'Send the signed lease' });

    expect(res.body.task.status).toBe('completed');
    expect(res.body.task.completedAt).not.toBeNull();
  });

  test('a request cannot set columns the form does not offer', async () => {
    const forcedId = '11111111-1111-4111-8111-111111111111';
    const res = await as(team.agent).post('/tasks', { title: 'Sneaky', id: forcedId, completedAt: '2020-01-01T00:00:00Z' });

    expect(res.status).toBe(201);
    expect(res.body.task.id).not.toBe(forcedId);
    expect(res.body.task.completedAt).toBeNull();
  });

  test('overdue excludes finished and cancelled work', async () => {
    const past = '2020-01-01T00:00:00.000Z';
    await as(team.agent).post('/tasks', { title: 'still open', dueDate: past });
    await as(team.agent).post('/tasks', { title: 'cancelled', dueDate: past, status: 'cancelled' });
    const done = await as(team.agent).post('/tasks', { title: 'done', dueDate: past });
    await as(team.agent).put(`/tasks/${done.body.task.id}/complete`);

    const res = await as(team.agent).get('/tasks?overdue=true');

    expect(res.body.tasks.map((task) => task.title)).toEqual(['still open']);
  });
});

describe('activities', () => {
  test('a logged activity shows up in the list', async () => {
    const created = await as(team.agent).post('/activities', { type: 'call', summary: 'Spoke about the renewal', description: '' });
    const list = await as(team.agent).get('/activities');

    expect(created.status).toBe(201);
    expect(list.body.activities).toHaveLength(1);
    expect(list.body.activities[0]).toMatchObject({ type: 'call', summary: 'Spoke about the renewal', description: null });
    expect(list.body.pagination.totalCount).toBe(1);
  });

  test('a call logged against a contact updates when they were last contacted', async () => {
    const contact = await as(team.agent).post('/contacts', { name: 'Priya Nair' });
    const id = contact.body.contact.id;

    await as(team.agent).post('/activities', { type: 'call', summary: 'Intro call', contactId: id });
    const after = await db.Contact.findByPk(id);

    expect(after.lastContacted).not.toBeNull();
  });

  test('a summary is required', async () => {
    const res = await as(team.agent).post('/activities', { type: 'note', summary: '' });

    expect(res.status).toBe(400);
    expect(res.body.details.map((detail) => detail.path)).toContain('summary');
  });
});

describe('deals', () => {
  const blankForm = { title: 'Unit 3C', stage: 'lead', status: 'open', value: '', probability: '', closeDate: '', contactId: '', companyId: '', description: '' };

  test('a form with the optional fields left empty is accepted', async () => {
    const res = await as(team.agent).post('/deals', blankForm);

    expect(res.status).toBe(201);
    expect(res.body.deal).toMatchObject({ title: 'Unit 3C', closeDate: null, contactId: null, companyId: null });
  });

  test('the pipeline keeps won and lost deals and reports a real win rate', async () => {
    const make = async (title, value) => (await as(team.manager).post('/deals', { ...blankForm, title, value })).body.deal.id;
    await make('open one', 1000);
    await make('open two', 3000);
    const won = await make('won', 5000);
    const lost = await make('lost', 7000);
    const alsoLost = await make('also lost', 9000);
    await as(team.manager).put(`/deals/${won}/stage`, { stage: 'closed_won' });
    await as(team.manager).put(`/deals/${lost}/stage`, { stage: 'closed_lost' });
    await as(team.manager).put(`/deals/${alsoLost}/stage`, { stage: 'closed_lost' });

    const { body } = await as(team.agent).get('/deals/pipeline');

    expect(body.pipeline.lead).toHaveLength(2);
    expect(body.pipeline.closed_won).toHaveLength(1);
    expect(body.pipeline.closed_lost).toHaveLength(2);
    // Totals describe the open pipeline only.
    expect(body.stats).toMatchObject({ totalDeals: 2, totalValue: 4000, avgDealSize: 2000, wonCount: 1, lostCount: 2, winRate: 33 });
  });

  test('the win rate is empty, not zero, before any deal is decided', async () => {
    await as(team.agent).post('/deals', blankForm);
    const { body } = await as(team.agent).get('/deals/pipeline');

    expect(body.stats.winRate).toBeNull();
  });

  test('moving a deal back out of Won reopens it', async () => {
    const id = (await as(team.agent).post('/deals', blankForm)).body.deal.id;
    await as(team.agent).put(`/deals/${id}/stage`, { stage: 'closed_won' });
    const reopened = await as(team.agent).put(`/deals/${id}/stage`, { stage: 'negotiation' });

    expect(reopened.body.deal).toMatchObject({ stage: 'negotiation', status: 'open' });
  });
});

describe('properties (companies) and contacts', () => {
  test('the property count is the number of properties, however many records hang off each', async () => {
    const property = await as(team.manager).post('/companies', { name: 'Maplewood Condominiums' });
    const companyId = property.body.company.id;
    await as(team.manager).post('/companies', { name: 'Riverside Shops' });
    for (const name of ['A', 'B', 'C']) {
      await as(team.agent).post('/contacts', { name, companyId });
      await as(team.agent).post('/deals', { title: `deal ${name}`, stage: 'lead', status: 'open', companyId });
    }

    const { body } = await as(team.agent).get('/companies');

    expect(body.companies).toHaveLength(2);
    expect(body.pagination.totalCount).toBe(2);
  });

  test('every lead source the database knows is accepted', async () => {
    for (const source of ['website', 'referral', 'social_media', 'cold_outreach', 'event', 'advertisement', 'other']) {
      const res = await as(team.agent).post('/contacts', { name: `From ${source}`, source });
      expect(res.status).toBe(201);
    }
  });
});
