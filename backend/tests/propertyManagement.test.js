'use strict';

// Properties, units, leases, the rent roll and maintenance requests.

const { api, db, resetDatabase, createTeam, closeDatabase } = require('./helpers');

let team;
let manager;
let agent;

beforeEach(async () => {
  await resetDatabase();
  team = await createTeam();
  manager = as(team.manager);
  agent = as(team.agent);
});
afterAll(closeDatabase);

function as(who) {
  const send = (method) => (path, body) => api()[method](`/api${path}`).set(who.auth).send(body);
  return { get: send('get'), post: send('post'), put: send('put'), delete: send('delete') };
}

const isoDate = (daysFromToday) => new Date(Date.now() + daysFromToday * 86400000).toISOString().slice(0, 10);

async function makeProperty(fields = {}) {
  const res = await manager.post('/properties', { name: 'Harbor View Apartments', type: 'residential', ...fields });
  expect(res.status).toBe(201);
  return res.body.property;
}

async function makeUnit(propertyId, label = '1A', fields = {}) {
  const res = await manager.post('/units', { propertyId, label, marketRent: 1500, ...fields });
  expect(res.status).toBe(201);
  return res.body.unit;
}

async function makeContact(name = 'Dana Whitfield', fields = {}) {
  const res = await agent.post('/contacts', { name, ...fields });
  expect(res.status).toBe(201);
  return res.body.contact;
}

async function makeLease(unitId, tenantContactId, fields = {}) {
  return manager.post('/leases', {
    unitId,
    tenantContactId,
    startDate: isoDate(-30),
    endDate: isoDate(335),
    rentAmount: 1450,
    depositAmount: 1450,
    ...fields
  });
}

describe('properties', () => {
  test('a property keeps its type and address', async () => {
    const property = await makeProperty({
      type: 'commercial', addressLine1: '200 Market St', city: 'San Francisco', state: 'CA', postalCode: '94105'
    });

    const { body } = await agent.get(`/properties/${property.id}`);

    expect(body.property).toMatchObject({
      name: 'Harbor View Apartments', type: 'commercial', addressLine1: '200 Market St', city: 'San Francisco', postalCode: '94105'
    });
    expect(body.property.units).toEqual([]);
    expect(body.property.stats).toMatchObject({ unitCount: 0, occupiedCount: 0, occupancyRate: null, monthlyRent: 0 });
  });

  test('a form with the optional fields left empty is accepted', async () => {
    const res = await manager.post('/properties', {
      name: 'Blank Fields Building', type: '', addressLine1: '', addressLine2: '', city: '', state: '', postalCode: '', ownerContactId: '', notes: ''
    });

    expect(res.status).toBe(201);
    expect(res.body.property).toMatchObject({ type: 'residential', city: null, ownerContactId: null });
  });

  test('rejects an unknown type and a missing name', async () => {
    expect((await manager.post('/properties', { name: 'X', type: 'castle' })).status).toBe(400);
    expect((await manager.post('/properties', { type: 'residential' })).status).toBe(400);
  });

  test('the owner must be an existing contact', async () => {
    const owner = await makeContact('Olive Owner', { type: 'owner' });

    const missing = await manager.post('/properties', { name: 'A', ownerContactId: '00000000-0000-4000-8000-000000000000' });
    const property = await makeProperty({ ownerContactId: owner.id });
    const { body } = await agent.get(`/properties/${property.id}`);

    expect(missing.status).toBe(400);
    expect(body.property.owner).toMatchObject({ id: owner.id, name: 'Olive Owner' });
  });

  test('a request cannot set columns the form does not offer', async () => {
    const res = await manager.post('/properties', { name: 'Sneaky', isActive: false, id: '00000000-0000-4000-8000-000000000001' });

    expect(res.body.property.isActive).toBe(true);
    expect(res.body.property.id).not.toBe('00000000-0000-4000-8000-000000000001');
  });

  test('the list reports occupancy, rent and open maintenance for each property', async () => {
    const property = await makeProperty();
    const [a, , c] = [await makeUnit(property.id, '1A'), await makeUnit(property.id, '1B'), await makeUnit(property.id, '1C')];
    await makeLease(a.id, (await makeContact('A Tenant')).id, { rentAmount: 1400 });
    await makeLease(c.id, (await makeContact('C Tenant')).id, { rentAmount: 1600.5 });
    await agent.post('/maintenance', { propertyId: property.id, title: 'Leaking tap' });
    await agent.post('/maintenance', { propertyId: property.id, title: 'Done already', status: 'completed' });
    await makeProperty({ name: 'Empty Lot' });

    const { body } = await agent.get('/properties');

    expect(body.pagination.totalCount).toBe(2);
    expect(body.properties.map((p) => p.name)).toEqual(['Empty Lot', 'Harbor View Apartments']);
    expect(body.properties[1].stats).toEqual({
      unitCount: 3, occupiedCount: 2, vacantCount: 1, occupancyRate: 67, monthlyRent: 3000.5, openMaintenanceCount: 1
    });
    expect(body.properties[0].stats).toMatchObject({ unitCount: 0, occupancyRate: null, openMaintenanceCount: 0 });
  });

  test('search and the type filter narrow the list', async () => {
    await makeProperty({ name: 'Harbor View', city: 'Oakland' });
    await makeProperty({ name: 'Downtown Tower', type: 'commercial', city: 'Portland' });

    expect((await agent.get('/properties?search=oak')).body.properties.map((p) => p.name)).toEqual(['Harbor View']);
    expect((await agent.get('/properties?type=commercial')).body.properties.map((p) => p.name)).toEqual(['Downtown Tower']);
  });

  test('a property with an active lease cannot be deleted; an empty one can', async () => {
    const property = await makeProperty();
    const unit = await makeUnit(property.id);
    const lease = (await makeLease(unit.id, (await makeContact()).id)).body.lease;

    const blocked = await manager.delete(`/properties/${property.id}`);
    await manager.post(`/leases/${lease.id}/end`, {});
    const allowed = await manager.delete(`/properties/${property.id}`);

    expect(blocked.status).toBe(409);
    expect(blocked.body.error).toMatch(/1 active lease\./);
    expect(allowed.status).toBe(200);
    expect((await agent.get(`/properties/${property.id}`)).status).toBe(404);
    expect((await agent.get('/properties')).body.properties).toHaveLength(0);
  });
});

describe('units', () => {
  test('a label is unique within a property, whatever its capitals, but not across properties', async () => {
    const first = await makeProperty();
    const second = await makeProperty({ name: 'Second Building' });
    await makeUnit(first.id, '4B');

    const duplicate = await manager.post('/units', { propertyId: first.id, label: '4b' });
    const elsewhere = await manager.post('/units', { propertyId: second.id, label: '4B' });

    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error).toMatch(/already has a unit called "4b"/);
    expect(elsewhere.status).toBe(201);
  });

  test('a removed unit frees its label', async () => {
    const property = await makeProperty();
    const unit = await makeUnit(property.id, '2A');

    await manager.delete(`/units/${unit.id}`);

    expect((await manager.post('/units', { propertyId: property.id, label: '2A' })).status).toBe(201);
  });

  test('renaming a unit to its own label is fine; to a taken label is not', async () => {
    const property = await makeProperty();
    const unit = await makeUnit(property.id, '1A');
    await makeUnit(property.id, '1B');

    expect((await manager.put(`/units/${unit.id}`, { label: '1A', bedrooms: 2 })).status).toBe(200);
    expect((await manager.put(`/units/${unit.id}`, { label: '1B' })).status).toBe(409);
  });

  test('a unit must belong to an existing property and keeps its numbers', async () => {
    const property = await makeProperty();

    const orphan = await manager.post('/units', { propertyId: '00000000-0000-4000-8000-000000000000', label: 'X' });
    const unit = await makeUnit(property.id, 'Suite 200', { bedrooms: '', bathrooms: '1.5', squareFeet: '850', marketRent: '2100.50' });

    expect(orphan.status).toBe(400);
    expect(unit).toMatchObject({ label: 'Suite 200', bedrooms: null, bathrooms: '1.5', squareFeet: 850, marketRent: '2100.50' });
  });

  test('the vacant filter lists only units without an active lease', async () => {
    const property = await makeProperty();
    const taken = await makeUnit(property.id, '1A');
    await makeUnit(property.id, '1B');
    await makeLease(taken.id, (await makeContact()).id);

    const all = (await agent.get(`/units?propertyId=${property.id}`)).body.units;
    const vacant = (await agent.get('/units?vacant=true')).body.units;

    expect(all.map((u) => [u.label, Boolean(u.activeLease)])).toEqual([['1A', true], ['1B', false]]);
    expect(vacant.map((u) => u.label)).toEqual(['1B']);
    expect(vacant[0].property.name).toBe('Harbor View Apartments');
  });

  test('a unit with an active lease cannot be removed', async () => {
    const property = await makeProperty();
    const unit = await makeUnit(property.id);
    await makeLease(unit.id, (await makeContact()).id);

    expect((await manager.delete(`/units/${unit.id}`)).status).toBe(409);
  });
});

describe('leases', () => {
  let property;
  let unit;
  let tenant;

  beforeEach(async () => {
    property = await makeProperty();
    unit = await makeUnit(property.id, '4B');
    tenant = await makeContact('Dana Whitfield');
  });

  test('a lease records who rents which unit, for how much', async () => {
    const res = await makeLease(unit.id, tenant.id);

    expect(res.status).toBe(201);
    expect(res.body.lease).toMatchObject({ status: 'active', rentAmount: '1450.00', depositAmount: '1450.00' });
    expect(res.body.lease.tenant.name).toBe('Dana Whitfield');
    expect(res.body.lease.unit).toMatchObject({ label: '4B', property: { name: 'Harbor View Apartments' } });
  });

  test('a prospect becomes a tenant when their lease starts; an owner stays an owner', async () => {
    const owner = await makeContact('Olive Owner', { type: 'owner' });
    const other = await makeUnit(property.id, '4C');

    await makeLease(unit.id, tenant.id);
    await makeLease(other.id, owner.id);

    expect((await db.Contact.findByPk(tenant.id)).type).toBe('tenant');
    expect((await db.Contact.findByPk(owner.id)).type).toBe('owner');
  });

  test('a unit cannot have two active leases', async () => {
    await makeLease(unit.id, tenant.id);

    const second = await makeLease(unit.id, (await makeContact('Second Person')).id);

    expect(second.status).toBe(409);
    expect(second.body.error).toMatch(/already has an active lease \(Dana Whitfield\)/);
    expect(await db.Lease.count()).toBe(1);
  });

  test('the database itself refuses a second active lease', async () => {
    await makeLease(unit.id, tenant.id);
    const row = { unitId: unit.id, tenantContactId: tenant.id, startDate: isoDate(0), rentAmount: 1, status: 'active' };

    await expect(db.Lease.create(row)).rejects.toThrow();
    await expect(db.Lease.create({ ...row, status: 'draft' })).resolves.toBeTruthy();
  });

  test('a draft does not occupy the unit, and cannot be activated while another lease is active', async () => {
    const draft = (await makeLease(unit.id, tenant.id, { status: 'draft' })).body.lease;
    expect((await db.Contact.findByPk(tenant.id)).type).toBe('prospect');
    expect((await agent.get('/units?vacant=true')).body.units).toHaveLength(1);

    const active = await makeLease(unit.id, (await makeContact('Current Tenant')).id);
    const activate = await manager.put(`/leases/${draft.id}`, { startDate: isoDate(0), rentAmount: 1500, status: 'active' });

    expect(active.status).toBe(201);
    expect(activate.status).toBe(409);
  });

  test('ending a lease frees the unit for the next tenant and keeps the old lease', async () => {
    const lease = (await makeLease(unit.id, tenant.id)).body.lease;

    const ended = await manager.post(`/leases/${lease.id}/end`, {});
    const next = await makeLease(unit.id, (await makeContact('Next Tenant')).id);

    expect(ended.status).toBe(200);
    // It was due to run for another 11 months, so it ended today.
    expect(ended.body.lease).toMatchObject({ status: 'ended', endDate: isoDate(0) });
    expect(next.status).toBe(201);
    expect(await db.Lease.count()).toBe(2);
    expect((await manager.post(`/leases/${lease.id}/end`, {})).status).toBe(409);
  });

  test('ending keeps an end date already in the past, and accepts a given date', async () => {
    const past = (await makeLease(unit.id, tenant.id, { startDate: isoDate(-400), endDate: isoDate(-35) })).body.lease;
    const other = await makeUnit(property.id, '4C');
    const monthly = (await makeLease(other.id, tenant.id, { endDate: '' })).body.lease;

    const first = await manager.post(`/leases/${past.id}/end`, {});
    const second = await manager.post(`/leases/${monthly.id}/end`, { endDate: isoDate(-3) });
    const tooEarly = await manager.post(`/leases/${monthly.id}/end`, { endDate: isoDate(-90) });

    expect(monthly.endDate).toBeNull();
    expect(first.body.lease.endDate).toBe(isoDate(-35));
    expect(second.body.lease.endDate).toBe(isoDate(-3));
    expect(tooEarly.status).toBe(409); // already ended
  });

  test('rejects bad dates, a missing rent, and records that do not exist', async () => {
    const backwards = await makeLease(unit.id, tenant.id, { startDate: isoDate(10), endDate: isoDate(5) });
    const noRent = await makeLease(unit.id, tenant.id, { rentAmount: '' });
    const negative = await makeLease(unit.id, tenant.id, { rentAmount: -5 });
    const noUnit = await makeLease('00000000-0000-4000-8000-000000000000', tenant.id);
    const noTenant = await makeLease(unit.id, '00000000-0000-4000-8000-000000000000');

    expect([backwards.status, noRent.status, negative.status, noUnit.status, noTenant.status]).toEqual([400, 400, 400, 400, 400]);
    expect(await db.Lease.count()).toBe(0);
  });

  test('editing a lease cannot move it to another unit or tenant', async () => {
    const lease = (await makeLease(unit.id, tenant.id)).body.lease;
    const other = await makeUnit(property.id, '9Z');

    const res = await manager.put(`/leases/${lease.id}`, {
      startDate: lease.startDate, rentAmount: 1600, unitId: other.id, tenantContactId: (await makeContact('Someone Else')).id
    });

    expect(res.body.lease).toMatchObject({ unitId: unit.id, tenantContactId: tenant.id, rentAmount: '1600.00' });
  });

  test('only a draft can be deleted', async () => {
    const active = (await makeLease(unit.id, tenant.id)).body.lease;
    const other = await makeUnit(property.id, '4C');
    const draft = (await makeLease(other.id, tenant.id, { status: 'draft' })).body.lease;

    expect((await manager.delete(`/leases/${active.id}`)).status).toBe(409);
    expect((await manager.delete(`/leases/${draft.id}`)).status).toBe(200);
  });

  test('the list puts active leases first, soonest to end at the top, and can show what expires soon', async () => {
    const units = [unit, await makeUnit(property.id, '5A'), await makeUnit(property.id, '5B'), await makeUnit(property.id, '5C')];
    await makeLease(units[0].id, tenant.id, { endDate: isoDate(200), rentAmount: 1 });
    await makeLease(units[1].id, tenant.id, { endDate: isoDate(20), rentAmount: 2 });
    await makeLease(units[2].id, tenant.id, { endDate: '', rentAmount: 3 });
    const old = (await makeLease(units[3].id, tenant.id, { startDate: isoDate(-400), endDate: isoDate(-40), rentAmount: 4 })).body.lease;
    await manager.post(`/leases/${old.id}/end`, {});

    const all = (await agent.get('/leases')).body.leases.map((lease) => Number(lease.rentAmount));
    const soon = (await agent.get('/leases?expiringWithinDays=60')).body.leases.map((lease) => Number(lease.rentAmount));
    const ended = (await agent.get('/leases?status=ended')).body.leases;

    expect(all).toEqual([2, 1, 3, 4]);
    expect(soon).toEqual([2]);
    expect(ended).toHaveLength(1);
  });

  test('leases can be listed for one property or one tenant', async () => {
    const elsewhere = await makeProperty({ name: 'Other Building' });
    const farUnit = await makeUnit(elsewhere.id, '1');
    const someone = await makeContact('Someone Else');
    await makeLease(unit.id, tenant.id);
    await makeLease(farUnit.id, someone.id);

    const byProperty = (await agent.get(`/leases?propertyId=${elsewhere.id}`)).body;
    const byTenant = (await agent.get(`/leases?tenantContactId=${tenant.id}`)).body;

    expect(byProperty.leases.map((lease) => lease.tenant.name)).toEqual(['Someone Else']);
    expect(byProperty.pagination.totalCount).toBe(1);
    expect(byTenant.leases.map((lease) => lease.unit.label)).toEqual(['4B']);
  });
});

describe('rent roll and portfolio summary', () => {
  test('every unit is listed with its tenant and rent, and the totals add up', async () => {
    const harbor = await makeProperty();
    const tower = await makeProperty({ name: 'Downtown Tower', type: 'commercial' });
    const a = await makeUnit(harbor.id, '1A', { marketRent: 1500 });
    await makeUnit(harbor.id, '1B', { marketRent: 1550 });
    const suite = await makeUnit(tower.id, 'Suite 200', { marketRent: 4000 });
    await makeUnit(tower.id, 'Suite 300', { marketRent: '' });
    await makeLease(a.id, (await makeContact('Ana')).id, { rentAmount: 1450.25, depositAmount: 1450.25, endDate: isoDate(30) });
    await makeLease(suite.id, (await makeContact('Acme Dental')).id, { rentAmount: 3900, depositAmount: '', endDate: isoDate(300) });

    const roll = (await agent.get('/leases/rent-roll')).body;
    const summary = (await agent.get('/properties/summary')).body.summary;

    expect(roll.rows.map((row) => [row.propertyName, row.unitLabel, row.tenantName, row.rentAmount])).toEqual([
      ['Downtown Tower', 'Suite 200', 'Acme Dental', 3900],
      ['Downtown Tower', 'Suite 300', null, null],
      ['Harbor View Apartments', '1A', 'Ana', 1450.25],
      ['Harbor View Apartments', '1B', null, null]
    ]);
    expect(roll.totals).toEqual({
      unitCount: 4, occupiedCount: 2, vacantCount: 2, occupancyRate: 50,
      monthlyRent: 5350.25, annualRent: 64203, vacancyLoss: 1550, depositsHeld: 1450.25
    });
    expect(summary).toEqual({
      propertyCount: 2, unitCount: 4, occupiedCount: 2, vacantCount: 2, occupancyRate: 50,
      monthlyRent: 5350.25, leasesExpiringSoon: 1, openMaintenanceCount: 0
    });
  });

  test('the rent roll can be limited to one property, and is empty with no units', async () => {
    expect((await agent.get('/leases/rent-roll')).body.totals).toMatchObject({ unitCount: 0, occupancyRate: null, monthlyRent: 0 });

    const harbor = await makeProperty();
    const other = await makeProperty({ name: 'Other' });
    await makeUnit(harbor.id, '1A');
    await makeUnit(other.id, '2A');

    const roll = (await agent.get(`/leases/rent-roll?propertyId=${other.id}`)).body;

    expect(roll.rows.map((row) => row.unitLabel)).toEqual(['2A']);
  });

  test('ended leases, drafts and removed units are left out', async () => {
    const property = await makeProperty();
    const [a, b, c] = [await makeUnit(property.id, 'A'), await makeUnit(property.id, 'B'), await makeUnit(property.id, 'C')];
    const tenant = await makeContact();
    const ended = (await makeLease(a.id, tenant.id)).body.lease;
    await manager.post(`/leases/${ended.id}/end`, {});
    await makeLease(b.id, tenant.id, { status: 'draft' });
    await manager.delete(`/units/${c.id}`);

    const { totals, rows } = (await agent.get('/leases/rent-roll')).body;

    expect(rows.map((row) => row.unitLabel)).toEqual(['A', 'B']);
    expect(totals).toMatchObject({ unitCount: 2, occupiedCount: 0, monthlyRent: 0 });
  });
});

describe('maintenance requests', () => {
  let property;
  let unit;

  beforeEach(async () => {
    property = await makeProperty();
    unit = await makeUnit(property.id, '4B');
  });

  test('an agent can log a request with only a property and a title', async () => {
    const res = await agent.post('/maintenance', {
      propertyId: property.id, title: 'Heater not working', unitId: '', description: '', priority: '', status: '',
      requestedByContactId: '', vendorContactId: '', assignedUserId: '', cost: ''
    });

    expect(res.status).toBe(201);
    expect(res.body.request).toMatchObject({ priority: 'medium', status: 'open', unitId: null, completedAt: null, cost: null });
    expect(res.body.request.property.name).toBe('Harbor View Apartments');
  });

  test('the unit must be part of the property', async () => {
    const other = await makeProperty({ name: 'Other Building' });
    const farUnit = await makeUnit(other.id, '1');

    const wrong = await agent.post('/maintenance', { propertyId: property.id, unitId: farUnit.id, title: 'x' });
    const right = await agent.post('/maintenance', { propertyId: property.id, unitId: unit.id, title: 'x' });

    expect(wrong.status).toBe(400);
    expect(wrong.body.error).toBe('That unit is not part of this property');
    expect(right.body.request.unit.label).toBe('4B');
  });

  test('links to people are checked and returned', async () => {
    const tenant = await makeContact('Dana Whitfield');
    const vendor = await makeContact('Pat Plumber', { type: 'vendor', companyName: 'Bay Plumbing' });

    const res = await agent.post('/maintenance', {
      propertyId: property.id, title: 'Burst pipe', priority: 'urgent',
      requestedByContactId: tenant.id, vendorContactId: vendor.id, assignedUserId: team.manager.user.id, cost: '240.00'
    });
    const ghost = await agent.post('/maintenance', {
      propertyId: property.id, title: 'x', vendorContactId: '00000000-0000-4000-8000-000000000000'
    });

    expect(res.body.request).toMatchObject({
      cost: '240.00', requestedBy: { name: 'Dana Whitfield' }, vendor: { companyName: 'Bay Plumbing' }, assignedUser: { name: team.manager.user.name }
    });
    expect(ghost.status).toBe(400);
  });

  test('completing a request stamps the time; reopening clears it', async () => {
    const id = (await agent.post('/maintenance', { propertyId: property.id, title: 'Fix door' })).body.request.id;
    const base = { propertyId: property.id, title: 'Fix door' };

    const done = await agent.put(`/maintenance/${id}`, { ...base, status: 'completed', cost: 80 });
    const stamped = done.body.request.completedAt;
    const again = await agent.put(`/maintenance/${id}`, { ...base, status: 'completed', cost: 95 });
    const reopened = await agent.put(`/maintenance/${id}`, { ...base, status: 'in_progress' });

    expect(stamped).toBeTruthy();
    expect(again.body.request.completedAt).toBe(stamped);
    expect(reopened.body.request.completedAt).toBeNull();
  });

  test('work still to do comes first, most urgent at the top', async () => {
    const log = (title, fields) => agent.post('/maintenance', { propertyId: property.id, title, ...fields });
    await log('low', { priority: 'low' });
    await log('finished urgent', { priority: 'urgent', status: 'completed' });
    await log('urgent', { priority: 'urgent' });
    await log('medium in progress', { status: 'in_progress' });

    const all = (await agent.get('/maintenance')).body.requests.map((request) => request.title);
    const active = (await agent.get('/maintenance?status=active')).body;
    const urgent = (await agent.get('/maintenance?priority=urgent&status=open')).body.requests;

    expect(all).toEqual(['urgent', 'medium in progress', 'low', 'finished urgent']);
    expect(active.pagination.totalCount).toBe(3);
    expect(urgent.map((request) => request.title)).toEqual(['urgent']);
  });

  test('a property page lists its open requests only', async () => {
    await agent.post('/maintenance', { propertyId: property.id, unitId: unit.id, title: 'Open one' });
    await agent.post('/maintenance', { propertyId: property.id, title: 'Cancelled one', status: 'cancelled' });

    const { body } = await agent.get(`/properties/${property.id}`);

    expect(body.property.maintenanceRequests.map((request) => [request.title, request.unit?.label])).toEqual([['Open one', '4B']]);
    expect(body.property.stats.openMaintenanceCount).toBe(1);
  });
});

describe('who may change what', () => {
  test('an agent can read everything but cannot change properties, units or leases', async () => {
    const property = await makeProperty();
    const unit = await makeUnit(property.id);
    const tenant = await makeContact();
    const lease = (await makeLease(unit.id, tenant.id)).body.lease;

    const reads = await Promise.all(['/properties', `/properties/${property.id}`, '/properties/summary', '/units', '/leases', `/leases/${lease.id}`, '/leases/rent-roll', '/maintenance']
      .map((path) => agent.get(path)));
    const writes = await Promise.all([
      agent.post('/properties', { name: 'Nope' }),
      agent.put(`/properties/${property.id}`, { name: 'Nope' }),
      agent.delete(`/properties/${property.id}`),
      agent.post('/units', { propertyId: property.id, label: 'Z' }),
      agent.put(`/units/${unit.id}`, { label: 'Z' }),
      agent.delete(`/units/${unit.id}`),
      agent.post('/leases', { unitId: unit.id, tenantContactId: tenant.id, startDate: isoDate(0), rentAmount: 1 }),
      agent.put(`/leases/${lease.id}`, { startDate: isoDate(0), rentAmount: 1 }),
      agent.post(`/leases/${lease.id}/end`, {}),
      agent.delete(`/leases/${lease.id}`)
    ]);

    expect(reads.map((res) => res.status)).toEqual(reads.map(() => 200));
    expect(writes.map((res) => res.status)).toEqual(writes.map(() => 403));
    expect((await db.Lease.findByPk(lease.id)).status).toBe('active');
  });

  test('an agent can log and update maintenance but not delete it', async () => {
    const property = await makeProperty();
    const id = (await agent.post('/maintenance', { propertyId: property.id, title: 'Squeaky hinge' })).body.request.id;

    expect((await agent.put(`/maintenance/${id}`, { propertyId: property.id, title: 'Squeaky hinge', status: 'in_progress' })).status).toBe(200);
    expect((await agent.delete(`/maintenance/${id}`)).status).toBe(403);
    expect((await manager.delete(`/maintenance/${id}`)).status).toBe(200);
  });

  test('nothing is readable without signing in', async () => {
    for (const path of ['/properties', '/properties/summary', '/units', '/leases', '/leases/rent-roll', '/maintenance']) {
      expect((await api().get(`/api${path}`)).status).toBe(401);
    }
  });
});

describe('the leasing pipeline and contacts', () => {
  test('a deal can point at a property and a unit', async () => {
    const property = await makeProperty({ city: 'Oakland', state: 'CA' });
    const unit = await makeUnit(property.id, '4B');

    const made = await agent.post('/deals', { title: 'Dana for 4B', stage: 'showing', status: 'open', propertyId: property.id, unitId: unit.id });
    const { body } = await agent.get('/deals/pipeline');

    expect(made.status).toBe(201);
    expect(body.pipeline.showing[0]).toMatchObject({
      property: { name: 'Harbor View Apartments', city: 'Oakland' }, unit: { label: '4B' }
    });
    expect(Object.keys(body.pipeline)).toEqual(['inquiry', 'showing', 'application', 'approval', 'leased', 'lost']);
  });

  test('blank dropdowns fall back to the default instead of failing', async () => {
    const property = await makeProperty();
    const unit = await makeUnit(property.id);
    const contact = await agent.post('/contacts', { name: 'Blank Type', type: '', companyName: '' });
    const lease = await makeLease(unit.id, contact.body.contact.id, { status: '' });
    const edited = await manager.put(`/leases/${lease.body.lease.id}`, { startDate: isoDate(-30), rentAmount: 1500, status: '' });
    const renamed = await agent.put(`/contacts/${contact.body.contact.id}`, { name: 'Blank Type', type: '' });

    expect(contact.body.contact.type).toBe('prospect');
    expect(lease.body.lease.status).toBe('active');
    expect(edited.body.lease).toMatchObject({ status: 'active', rentAmount: '1500.00' });
    // Still a tenant: a blank type on the edit form does not undo that.
    expect(renamed.body.contact.type).toBe('tenant');
  });

  test('the old stage names are gone', async () => {
    const res = await agent.post('/deals', { title: 'Old style', stage: 'negotiation', status: 'open' });

    expect(res.status).toBe(400);
  });

  test('contacts have a type and a company name, and can be filtered by type', async () => {
    await makeContact('Pat Plumber', { type: 'vendor', companyName: 'Bay Plumbing' });
    await makeContact('Olive Owner', { type: 'owner' });
    await makeContact('Pia Prospect');

    const vendors = (await agent.get('/contacts?type=vendor')).body.contacts;
    const byCompany = (await agent.get('/contacts?search=bay%20plumb')).body.contacts;
    const bad = await agent.post('/contacts', { name: 'X', type: 'landlord' });

    expect(vendors.map((c) => [c.name, c.type, c.companyName])).toEqual([['Pat Plumber', 'vendor', 'Bay Plumbing']]);
    expect(byCompany).toHaveLength(1);
    expect((await agent.get('/contacts?type=prospect')).body.contacts.map((c) => c.name)).toEqual(['Pia Prospect']);
    expect(bad.status).toBe(400);
  });
});

describe('the sample portfolio', () => {
  test('loads cleanly and gives the demo something real to show', async () => {
    const { loadDemoData } = require('../scripts/demoData');

    const counts = await loadDemoData(db, { userId: team.agent.user.id });
    const summary = (await agent.get('/properties/summary')).body.summary;
    const roll = (await agent.get('/leases/rent-roll')).body;
    const pipeline = (await agent.get('/deals/pipeline')).body.pipeline;

    expect(counts).toMatchObject({ properties: 4, units: 17 });
    expect(summary).toMatchObject({ propertyCount: 4, unitCount: 17, occupiedCount: 13, vacantCount: 4, occupancyRate: 76 });
    expect(summary.leasesExpiringSoon).toBe(3);
    expect(summary.openMaintenanceCount).toBe(6);
    expect(roll.totals.monthlyRent).toBe(summary.monthlyRent);
    // Every stage of the pipeline has something in it.
    expect(Object.values(pipeline).every((deals) => deals.length > 0)).toBe(true);
    // Everyone with an active lease is a tenant, and only them.
    expect(await db.Contact.count({ where: { type: 'tenant' } })).toBe(13);
  });
});
