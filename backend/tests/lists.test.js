'use strict';

const { api, db, resetDatabase, createTeam, closeDatabase } = require('./helpers');

let team;
let agent;
const get = async (path) => (await api().get(`/api${path}`).set(team.manager.auth)).body;
const remove = (path) => api().delete(`/api${path}`).set(team.manager.auth);
const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

beforeEach(async () => {
  await resetDatabase();
  team = await createTeam();
  agent = team.agent.user;
});
afterAll(closeDatabase);

/** A property with one unit, and a contact. */
async function setUp() {
  const contact = await db.Contact.create({ name: 'Dana Whitfield', type: 'prospect' });
  const property = await db.Property.create({ name: 'Harbor View', type: 'residential' });
  const unit = await db.Unit.create({ propertyId: property.id, label: '3A' });
  return { contact, property, unit };
}

describe('paging', () => {
  // Every record shares the value the list sorts by, which is where a list
  // without a fixed tie-break repeats some rows and skips others.
  const many = (make) => Promise.all(Array.from({ length: 45 }, (_, index) => make(index)));
  const sameTime = new Date('2027-01-05T12:00:00Z');

  async function everyPage(path, key) {
    const ids = [];
    for (let page = 1; page <= 3; page += 1) {
      const body = await get(`${path}?limit=20&page=${page}`);
      expect(body.pagination).toMatchObject({ currentPage: page, totalPages: 3, totalCount: 45 });
      ids.push(...body[key].map((row) => row.id));
    }
    return ids;
  }

  test('each record of a long list appears exactly once across its pages', async () => {
    const { property, unit, contact } = await setUp();
    await many(() => db.Task.create({ title: 'Same', assignedUserId: agent.id, createdAt: sameTime }));
    await many(() => db.Deal.create({ title: 'Same', stage: 'inquiry', status: 'open', createdAt: sameTime }));
    await many(() => db.Activity.create({ type: 'note', summary: 'Same', timestamp: sameTime }));
    await many(() => db.MaintenanceRequest.create({ title: 'Same', propertyId: property.id, createdAt: sameTime }));
    await many(() => db.Lease.create({
      unitId: unit.id, tenantContactId: contact.id, startDate: '2027-01-01', endDate: '2027-12-31', rentAmount: 1000, status: 'draft'
    }));

    for (const [path, key] of [['/tasks', 'tasks'], ['/deals', 'deals'], ['/activities', 'activities'], ['/maintenance', 'requests'], ['/leases', 'leases']]) {
      const ids = await everyPage(path, key);
      expect(new Set(ids).size).toBe(45);
    }
  });
});

describe('search', () => {
  test('finds work by the people and places attached to it, and counts only the matches', async () => {
    const { contact, property, unit } = await setUp();
    const vendor = await db.Contact.create({ name: 'Ortiz Plumbing', type: 'vendor' });
    await db.Lease.create({ unitId: unit.id, tenantContactId: contact.id, startDate: '2027-01-01', rentAmount: 1000 });
    await db.Deal.create({ title: 'Two bedroom', stage: 'inquiry', status: 'open', contactId: contact.id, propertyId: property.id });
    await db.Deal.create({ title: 'Unrelated', stage: 'inquiry', status: 'open' });
    await db.Task.create({ title: 'Call back', assignedUserId: agent.id, contactId: contact.id });
    await db.Task.create({ title: 'Unrelated', assignedUserId: agent.id });
    await db.Activity.create({ type: 'call', summary: 'Left a message', timestamp: new Date(), contactId: contact.id });
    await db.Activity.create({ type: 'note', summary: 'Unrelated', timestamp: new Date() });
    await db.MaintenanceRequest.create({ title: 'No hot water', propertyId: property.id, unitId: unit.id, vendorContactId: vendor.id });

    const expectOne = async (path, key) => {
      const body = await get(path);
      expect([path, body[key].length, body.pagination.totalCount]).toEqual([path, 1, 1]);
    };
    await expectOne('/leases?search=whitfield', 'leases');
    await expectOne('/leases?search=harbor', 'leases');
    await expectOne('/leases?search=3a', 'leases');
    await expectOne('/deals?search=whitfield', 'deals');
    await expectOne('/deals?search=harbor', 'deals');
    await expectOne('/tasks?search=whitfield', 'tasks');
    await expectOne('/activities?search=whitfield', 'activities');
    await expectOne('/maintenance?search=harbor', 'requests');
    await expectOne('/maintenance?search=ortiz', 'requests');
    expect((await get('/leases?search=nobody')).leases).toHaveLength(0);
  });

  test('a lease search still respects the property filter', async () => {
    const { contact, unit, property } = await setUp();
    const other = await db.Property.create({ name: 'Elsewhere', type: 'residential' });
    await db.Lease.create({ unitId: unit.id, tenantContactId: contact.id, startDate: '2027-01-01', rentAmount: 1000 });

    expect((await get(`/leases?search=dana&propertyId=${property.id}`)).pagination.totalCount).toBe(1);
    expect((await get(`/leases?search=dana&propertyId=${other.id}`)).pagination.totalCount).toBe(0);
  });

  test('contacts can be listed newest first', async () => {
    await db.Contact.create({ name: 'Aaron', createdAt: new Date('2027-01-01') });
    await db.Contact.create({ name: 'Zoe', createdAt: new Date('2027-01-02') });

    expect((await get('/contacts?sort=createdAt')).contacts.map((row) => row.name)).toEqual(['Zoe', 'Aaron']);
    expect((await get('/contacts')).contacts.map((row) => row.name)).toEqual(['Aaron', 'Zoe']);
  });

  test('% and _ are ordinary characters', async () => {
    await db.Contact.bulkCreate([{ name: '100% Clean Co' }, { name: 'a_b' }, { name: 'Plain' }]);

    expect((await get('/contacts?search=%25')).contacts.map((row) => row.name)).toEqual(['100% Clean Co']);
    expect((await get('/contacts?search=_')).contacts.map((row) => row.name)).toEqual(['a_b']);
  });
});

describe('tasks', () => {
  const create = (body) => api().post('/api/tasks').set(team.agent.auth).send(body);

  test('a due date is the calendar day that was typed', async () => {
    const res = await create({ title: 'Inspect', dueDate: '2027-03-05' });
    expect(res.body.task.dueDate).toBe('2027-03-05');
  });

  test('something due today is due soon, not overdue', async () => {
    await create({ title: 'today', dueDate: day(0) });
    await create({ title: 'yesterday', dueDate: day(-1) });
    const { tasks } = await get('/tasks');
    const flags = Object.fromEntries(tasks.map((task) => [task.title, [task.isOverdue, task.isDueSoon]]));

    expect(flags).toEqual({ today: [false, true], yesterday: [true, false] });
  });

  test('"active" lists what is still to do, and the full list puts it first', async () => {
    await create({ title: 'done but urgent', priority: 'urgent', status: 'completed' });
    await create({ title: 'cancelled', status: 'cancelled' });
    await create({ title: 'started', status: 'in_progress' });
    await create({ title: 'waiting', priority: 'low' });

    expect((await get('/tasks?status=active')).tasks.map((task) => task.title)).toEqual(['started', 'waiting']);
    expect((await get('/tasks')).tasks.slice(0, 2).map((task) => task.title)).toEqual(['started', 'waiting']);
  });
});

test('tasks are listed by due date, overdue first and undated last, then by priority', async () => {
  await db.Task.create({ assignedUserId: agent.id, title: 'undated urgent', priority: 'urgent' });
  await db.Task.create({ assignedUserId: agent.id, title: 'later low', priority: 'low', dueDate: '2099-01-02' });
  await db.Task.create({ assignedUserId: agent.id, title: 'later high', priority: 'high', dueDate: '2099-01-02' });
  await db.Task.create({ assignedUserId: agent.id, title: 'overdue low', priority: 'low', dueDate: '2020-01-01' });

  expect((await get('/tasks')).tasks.map((task) => task.title)).toEqual(['overdue low', 'later high', 'later low', 'undated urgent']);
});

describe('a maintenance request whose vendor was deleted', () => {
  test('can still be completed, but the deleted vendor cannot be chosen anew', async () => {
    const { property } = await setUp();
    const vendor = await db.Contact.create({ name: 'Gone Plumbing', type: 'vendor', isActive: false });
    const open = { title: 'Leak', propertyId: property.id };
    const request = await db.MaintenanceRequest.create({ ...open, vendorContactId: vendor.id });
    const other = await db.MaintenanceRequest.create(open);
    const put = (id, body) => api().put(`/api/maintenance/${id}`).set(team.manager.auth).send(body);

    expect((await put(request.id, { ...open, vendorContactId: vendor.id, status: 'completed' })).status).toBe(200);
    expect((await put(other.id, { ...open, vendorContactId: vendor.id })).status).toBe(400);
  });
});

test('a finished request cannot be reopened on a property that was removed', async () => {
  const { property } = await setUp();
  const body = { title: 'Leak', propertyId: property.id };
  const request = await db.MaintenanceRequest.create({ ...body, status: 'completed' });
  const put = (status) => api().put(`/api/maintenance/${request.id}`).set(team.agent.auth).send({ ...body, status });
  expect((await remove(`/properties/${property.id}`)).status).toBe(200);

  expect((await put('open')).status).toBe(400);
  expect((await put('completed')).status).toBe(200);
});

test('nor for a unit that was removed, even when the change does not mention the unit', async () => {
  const { property } = await setUp();
  const unit = await db.Unit.create({ label: '9Z', propertyId: property.id, isActive: false });
  const body = { title: 'Leak', propertyId: property.id };
  const request = await db.MaintenanceRequest.create({ ...body, unitId: unit.id, status: 'completed' });
  const put = (extra) => api().put(`/api/maintenance/${request.id}`).set(team.agent.auth).send({ ...body, status: 'open', ...extra });

  expect((await put()).status).toBe(400);
  expect((await put({ unitId: '' })).status).toBe(200); // now for the whole property
});

describe('a draft lease', () => {
  const setUpDraft = async () => {
    const property = await db.Property.create({ name: 'Draft House' });
    const unit = await db.Unit.create({ label: '1', propertyId: property.id });
    const tenant = await db.Contact.create({ name: 'Dana' });
    const terms = { startDate: '2027-02-01', rentAmount: 1000 };
    const lease = await db.Lease.create({ ...terms, unitId: unit.id, tenantContactId: tenant.id, status: 'draft' });
    return { property, lease, start: () => api().put(`/api/leases/${lease.id}`).set(team.manager.auth).send({ ...terms, status: 'active' }) };
  };

  test('keeps its property from being removed', async () => {
    const { property } = await setUpDraft();
    const refused = await remove(`/properties/${property.id}`);
    expect(refused.status).toBe(409);
    expect(refused.body.error).toBe('This property still has 1 draft lease. Close it first.');
  });

  test('cannot start once its property is gone', async () => {
    const { property, lease, start } = await setUpDraft();
    await property.update({ isActive: false });
    expect((await start()).status).toBe(400);
    expect((await lease.reload()).status).toBe('draft');

    await property.update({ isActive: true });
    expect((await start()).status).toBe(200);
  });
});

describe('records with work attached cannot be removed', () => {
  test('a property with an open deal and maintenance, until both are closed', async () => {
    const { property } = await setUp();
    const deal = await db.Deal.create({ title: 'Interested', stage: 'inquiry', status: 'open', propertyId: property.id });
    const repairs = await Promise.all(['Roof', 'Gate'].map((title) => db.MaintenanceRequest.create({ title, propertyId: property.id })));

    const refused = await remove(`/properties/${property.id}`);
    expect(refused.status).toBe(409);
    expect(refused.body.error).toBe('This property still has 1 open deal and 2 open maintenance requests. Close them first.');

    await deal.update({ stage: 'lost', status: 'lost' });
    await Promise.all(repairs.map((request) => request.update({ status: 'completed' })));
    expect((await remove(`/properties/${property.id}`)).status).toBe(200);
  });

  test('a unit with an open maintenance request', async () => {
    const { property, unit } = await setUp();
    await db.MaintenanceRequest.create({ title: 'Leak', propertyId: property.id, unitId: unit.id });
    expect((await remove(`/units/${unit.id}`)).status).toBe(409);
  });

  test('a tenant with a lease, or an owner with properties; anyone else can go', async () => {
    const { contact, unit, property } = await setUp();
    const owner = await db.Contact.create({ name: 'Olive Owner', type: 'owner' });
    await property.update({ ownerContactId: owner.id });
    await db.Property.create({ name: 'Second', type: 'commercial', ownerContactId: owner.id });
    const lease = await db.Lease.create({ unitId: unit.id, tenantContactId: contact.id, startDate: '2027-01-01', rentAmount: 1000 });

    expect((await remove(`/contacts/${contact.id}`)).status).toBe(409);
    expect((await remove(`/contacts/${owner.id}`)).body.error).toContain('Olive Owner still has 2 properties.');

    await lease.update({ status: 'ended', endDate: '2027-01-31' });
    expect((await remove(`/contacts/${contact.id}`)).status).toBe(200);
  });
});
