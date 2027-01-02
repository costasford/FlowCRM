'use strict';

const { api, db, resetDatabase, createTeam, closeDatabase } = require('./helpers');

// What the contact and deal pages ask for.

let team;
let dana;
let vic;

beforeEach(async () => {
  await resetDatabase();
  team = await createTeam();
  dana = await db.Contact.create({ name: 'Dana Whitfield', type: 'tenant' });
  vic = await db.Contact.create({ name: 'Vic Vendor', type: 'vendor' });
});
afterAll(closeDatabase);

const get = (path, who = team.agent) => api().get(path).set(who.auth);

describe('an address that leads nowhere', () => {
  const nobody = '00000000-0000-4000-8000-000000000000';
  const body = { name: 'X', title: 'X', stage: 'inquiry', status: 'open' };

  test.each(['contacts', 'deals'])('%s: 404 for an unknown id, 400 for something that is not an id', async (list) => {
    for (const [id, status] of [[nobody, 404], ['not-an-id', 400]]) {
      const path = `/api/${list}/${id}`;
      expect((await get(path)).status).toBe(status);
      expect((await api().put(path).set(team.manager.auth).send(body)).status).toBe(status);
      expect((await api().delete(path).set(team.manager.auth)).status).toBe(status);
    }
  });

  test('a deleted contact has no page any more', async () => {
    expect((await get(`/api/contacts/${dana.id}`)).body.contact.name).toBe('Dana Whitfield');
    await dana.update({ isActive: false });
    expect((await get(`/api/contacts/${dana.id}`)).status).toBe(404);
  });
});

describe('everything about one contact', () => {
  test('properties they own', async () => {
    const mine = await db.Property.create({ name: 'Mill Court', ownerContactId: dana.id });
    await db.Property.create({ name: 'Harbor View', ownerContactId: vic.id });

    const { body } = await get(`/api/properties?ownerContactId=${dana.id}`);
    expect(body.properties.map((property) => property.id)).toEqual([mine.id]);
    expect(body.pagination.totalCount).toBe(1);
  });

  test('maintenance they reported or were hired for, also within a search', async () => {
    const property = await db.Property.create({ name: 'Mill Court' });
    const add = (title, links) => db.MaintenanceRequest.create({ title, propertyId: property.id, ...links });
    await add('Leaking tap', { requestedByContactId: dana.id, vendorContactId: vic.id });
    await add('Broken lock', { requestedByContactId: dana.id });
    await add('Paint the hall', { vendorContactId: vic.id });
    await add('Nobody yet', {});

    const titles = async (query) => (await get(`/api/maintenance?${query}`)).body.requests.map((request) => request.title).sort();
    expect(await titles(`contactId=${dana.id}`)).toEqual(['Broken lock', 'Leaking tap']);
    expect(await titles(`contactId=${vic.id}`)).toEqual(['Leaking tap', 'Paint the hall']);
    // The search matches every request by its property; the contact still narrows it.
    expect(await titles(`contactId=${vic.id}&search=mill`)).toEqual(['Leaking tap', 'Paint the hall']);
    expect(await titles(`contactId=${vic.id}&search=paint`)).toEqual(['Paint the hall']);
  });

  test('a filter that is not an id is refused', async () => {
    expect((await get('/api/properties?ownerContactId=dana')).status).toBe(400);
    expect((await get('/api/maintenance?contactId=dana')).status).toBe(400);
  });
});

test('deleting a deal keeps its tasks and history, on the contact', async () => {
  const deal = await db.Deal.create({ title: 'Dana at 3A', contactId: dana.id });
  const links = { contactId: dana.id, dealId: deal.id };
  const task = await db.Task.create({ title: 'Send the lease', assignedUserId: team.agent.user.id, ...links });
  const call = await db.Activity.create({ type: 'call', summary: 'Talked about parking', ...links });

  expect((await api().delete(`/api/deals/${deal.id}`).set(team.agent.auth)).status).toBe(403);
  expect((await api().delete(`/api/deals/${deal.id}`).set(team.manager.auth)).status).toBe(200);

  expect(await db.Deal.findByPk(deal.id)).toBeNull();
  for (const kept of [task, call]) {
    await kept.reload();
    expect(kept).toMatchObject({ contactId: dana.id, dealId: null });
  }
});

test('work logged before a deal had a prospect goes to the prospect it got', async () => {
  const deal = await db.Deal.create({ title: 'Studio', contactId: dana.id });
  const call = await db.Activity.create({ type: 'call', summary: 'Who was this?', dealId: deal.id });
  const other = await db.Activity.create({ type: 'call', summary: 'Asked the vendor', dealId: deal.id, contactId: vic.id });
  await api().delete(`/api/deals/${deal.id}`).set(team.manager.auth);
  await call.reload();
  await other.reload();
  expect([call.contactId, other.contactId]).toEqual([dana.id, vic.id]);
});

test('two deletes of one deal at once: one succeeds, the other finds nothing', async () => {
  const deal = await db.Deal.create({ title: 'Studio' });
  const remove = () => api().delete(`/api/deals/${deal.id}`).set(team.manager.auth);
  const answers = await Promise.all([remove(), remove(), remove()]);
  expect(answers.map((answer) => answer.status).sort()).toEqual([200, 404, 404]);
});

test('lists say when the person or building they name was deleted', async () => {
  const property = await db.Property.create({ name: 'Mill Court' });
  const unit = await db.Unit.create({ label: '1A', propertyId: property.id });
  const links = { contactId: dana.id, propertyId: property.id };
  await db.Deal.create({ title: 'Old deal', stage: 'lost', status: 'lost', ...links });
  await db.Task.create({ title: 'Old task', contactId: dana.id, assignedUserId: team.agent.user.id });
  await db.Activity.create({ type: 'call', summary: 'Old call', contactId: dana.id });
  await db.Lease.create({ unitId: unit.id, tenantContactId: dana.id, status: 'ended', startDate: '2025-01-01', endDate: '2025-12-31', rentAmount: 1000 });
  await db.MaintenanceRequest.create({ title: 'Old job', status: 'completed', propertyId: property.id, requestedByContactId: dana.id, vendorContactId: vic.id });

  const flags = async () => {
    const rows = async (path, key) => (await get(`/api/${path}`)).body[key][0];
    const [deal, task, activity, lease, request] = await Promise.all([
      rows('deals', 'deals'), rows('tasks', 'tasks'), rows('activities', 'activities'), rows('leases', 'leases'), rows('maintenance', 'requests')
    ]);
    return [deal.contact, deal.property, task.contact, activity.contact, lease.tenant, lease.unit.property, request.property, request.requestedBy, request.vendor]
      .map((record) => record.isActive);
  };
  expect(await flags()).toEqual(Array(9).fill(true));
  await Promise.all([dana, vic, property].map((record) => record.update({ isActive: false })));
  expect(await flags()).toEqual(Array(9).fill(false));
});
