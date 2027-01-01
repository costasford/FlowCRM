'use strict';

// Its own file, because the time zone is read once, when the app loads.
process.env.APP_TIMEZONE = 'America/New_York';

const { api, db, resetDatabase, createTeam, closeDatabase } = require('./helpers');
const { today, daysFromNow } = require('../config/calendar');

const setClock = (time) => jest.spyOn(Date, 'now').mockReturnValue(Date.parse(time));
afterEach(() => jest.restoreAllMocks());
afterAll(closeDatabase);

test('the day changes at midnight where the business is, not in UTC', () => {
  setClock('2027-03-06T04:59:00Z');
  expect(today()).toBe('2027-03-05');
  setClock('2027-03-06T05:01:00Z');
  expect(today()).toBe('2027-03-06');
});

test('counting days crosses months, leap days and clock changes', () => {
  setClock('2028-02-28T12:00:00Z');
  expect([daysFromNow(-1), daysFromNow(1), daysFromNow(2)]).toEqual(['2028-02-27', '2028-02-29', '2028-03-01']);
  setClock('2027-03-13T23:30:00Z'); // the clocks go forward that night
  expect([daysFromNow(1), daysFromNow(2)]).toEqual(['2027-03-14', '2027-03-15']);
});

test('at 9 in the evening, work due today is not overdue and a lease ends today', async () => {
  await resetDatabase();
  setClock('2027-03-06T02:00:00Z');
  const { agent, manager } = await createTeam();
  const property = await db.Property.create({ name: 'Evening House' });
  const unit = await db.Unit.create({ label: '1', propertyId: property.id });
  const tenant = await db.Contact.create({ name: 'Dana' });
  const lease = await db.Lease.create({ unitId: unit.id, tenantContactId: tenant.id, startDate: '2027-01-01', rentAmount: 1000, status: 'active' });
  await db.Task.create({ title: 'Call back', assignedUserId: agent.user.id, dueDate: '2027-03-05' });

  const { stats } = (await api().get('/api/tasks/dashboard').set(agent.auth)).body;
  expect(stats).toMatchObject({ overdue: 0, dueSoon: 1 });

  const ended = await api().post(`/api/leases/${lease.id}/end`).set(manager.auth).send({});
  expect(ended.body.lease.endDate).toBe('2027-03-05');
});
