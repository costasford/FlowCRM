'use strict';

/**
 * The sample portfolio behind the public demo: four properties, their units,
 * the people involved, leases, maintenance and a leasing pipeline. Dates are
 * relative to the day it is loaded, so the demo never looks stale.
 *
 * Used by the seeder (`npm run seed`) and by `npm run reset-demo`.
 */

const day = (offset) => new Date(Date.now() + offset * 24 * 60 * 60 * 1000);
const date = (offset) => day(offset).toISOString().slice(0, 10);

const PROPERTIES = [
  {
    name: 'Harbor View Apartments', type: 'residential', owner: 'Olivia Hart',
    addressLine1: '1200 Lakeshore Ave', city: 'Oakland', state: 'CA', postalCode: '94606',
    notes: 'Three-storey walk-up, built 1998. Laundry room on the ground floor.',
    units: [
      ['1A', 1, 1, 640, 1850], ['1B', 2, 1, 820, 2300], ['2A', 1, 1, 640, 1875],
      ['2B', 2, 1, 820, 2350], ['3A', 1, 1, 650, 1900], ['3B', 2, 2, 910, 2600]
    ]
  },
  {
    name: 'Maplewood Townhomes', type: 'residential', owner: 'Olivia Hart',
    addressLine1: '48 Maplewood Ct', city: 'Portland', state: 'OR', postalCode: '97214',
    notes: 'Four attached townhomes with garages.',
    units: [['Unit 1', 3, 2.5, 1480, 3100], ['Unit 2', 3, 2.5, 1480, 3100], ['Unit 3', 2, 1.5, 1210, 2700], ['Unit 4', 2, 1.5, 1210, 2700]]
  },
  {
    name: 'Downtown Office Tower', type: 'commercial', owner: 'Marcus Bell',
    addressLine1: '200 Market St', city: 'San Francisco', state: 'CA', postalCode: '94105',
    notes: 'Four office floors above a lobby. Elevator service contract renews each March.',
    units: [['Suite 100', null, null, 2400, 9600], ['Suite 200', null, null, 3100, 12400], ['Suite 300', null, null, 3100, 12400], ['Suite 400', null, null, 2800, 11800]]
  },
  {
    name: 'Riverside Shopping Center', type: 'commercial', owner: 'Marcus Bell',
    addressLine1: '75 River Rd', city: 'Sacramento', state: 'CA', postalCode: '95814',
    notes: 'Strip of three retail bays with shared parking.',
    units: [['Shop 1', null, null, 1800, 5400], ['Shop 2', null, null, 1500, 4500], ['Shop 3', null, null, 2200, 6600]]
  }
];

// name, type, company, position, email, phone, source
const CONTACTS = [
  ['Olivia Hart', 'owner', 'Hart Family Holdings LLC', 'Owner', 'olivia@hartholdings.example', '(510) 555-0101', 'referral'],
  ['Marcus Bell', 'owner', 'Bell Commercial Partners', 'Managing Partner', 'marcus@bellcp.example', '(415) 555-0102', 'referral'],
  ['Pat Nguyen', 'vendor', 'Bay Plumbing & Drain', 'Plumber', 'pat@bayplumbing.example', '(510) 555-0111', 'other'],
  ['Rosa Alvarez', 'vendor', 'Alvarez Heating & Air', 'HVAC Technician', 'rosa@alvarezhvac.example', '(916) 555-0112', 'other'],
  ['Dev Patel', 'vendor', 'Brightline Electric', 'Electrician', 'dev@brightline.example', '(415) 555-0113', 'other'],
  ['Dana Whitfield', 'prospect', null, null, 'dana.whitfield@example.com', '(510) 555-0121', 'website'],
  ['Jordan Lee', 'prospect', null, null, 'jordan.lee@example.com', '(510) 555-0122', 'website'],
  ['Priya Raman', 'prospect', null, null, 'priya.raman@example.com', '(503) 555-0123', 'referral'],
  ['Sam Okafor', 'prospect', null, null, 'sam.okafor@example.com', '(510) 555-0124', 'advertisement'],
  ['Elena Costa', 'prospect', null, null, 'elena.costa@example.com', '(503) 555-0125', 'social_media'],
  ['Tom Becker', 'prospect', 'Becker & Ross Architects', 'Principal', 'tom@beckerross.example', '(415) 555-0126', 'cold_outreach'],
  ['Mei Tanaka', 'prospect', 'Kumo Tea House', 'Owner', 'mei@kumotea.example', '(916) 555-0127', 'event'],
  ['Noah Fischer', 'prospect', null, null, 'noah.fischer@example.com', '(510) 555-0128', 'website'],
  ['Grace Kim', 'prospect', null, null, 'grace.kim@example.com', '(510) 555-0131', 'website'],
  ['Andre Silva', 'prospect', null, null, 'andre.silva@example.com', '(510) 555-0132', 'referral'],
  ['Hannah Wright', 'prospect', null, null, 'hannah.wright@example.com', '(510) 555-0133', 'website'],
  ['Luis Romero', 'prospect', null, null, 'luis.romero@example.com', '(510) 555-0134', 'referral'],
  ['Fatima Noor', 'prospect', null, null, 'fatima.noor@example.com', '(503) 555-0135', 'website'],
  ['Ben Carter', 'prospect', null, null, 'ben.carter@example.com', '(503) 555-0136', 'advertisement'],
  ['Chloe Martin', 'prospect', null, null, 'chloe.martin@example.com', '(503) 555-0137', 'referral'],
  ['Ivy Chen', 'prospect', 'Northstar Dental Group', 'Office Manager', 'ivy@northstardental.example', '(415) 555-0138', 'cold_outreach'],
  ['Raj Mehta', 'prospect', 'Ledgerline Accounting', 'Partner', 'raj@ledgerline.example', '(415) 555-0139', 'referral'],
  ['Sofia Russo', 'prospect', 'Russo Legal', 'Attorney', 'sofia@russolegal.example', '(415) 555-0140', 'referral'],
  ['Owen Brooks', 'prospect', 'Riverside Bikes', 'Owner', 'owen@riversidebikes.example', '(916) 555-0141', 'event'],
  ['Nina Petrova', 'prospect', 'Petrova Bakery', 'Owner', 'nina@petrovabakery.example', '(916) 555-0142', 'website'],
  ['Kai Anders', 'prospect', null, null, 'kai.anders@example.com', '(510) 555-0143', 'website']
];

// property, unit, tenant, start offset, end offset (null = month-to-month), rent, status
const LEASES = [
  ['Harbor View Apartments', '1A', 'Grace Kim', -320, 45, 1800, 'active'],
  ['Harbor View Apartments', '1B', 'Andre Silva', -200, 165, 2250, 'active'],
  ['Harbor View Apartments', '2A', 'Hannah Wright', -500, null, 1825, 'active'],
  ['Harbor View Apartments', '2B', 'Luis Romero', -90, 275, 2350, 'active'],
  ['Harbor View Apartments', '3B', 'Kai Anders', -700, -335, 2400, 'ended'],
  ['Harbor View Apartments', '3B', 'Noah Fischer', -30, 335, 2600, 'active'],
  ['Maplewood Townhomes', 'Unit 1', 'Fatima Noor', -340, 25, 3000, 'active'],
  ['Maplewood Townhomes', 'Unit 2', 'Ben Carter', -150, 215, 3100, 'active'],
  ['Maplewood Townhomes', 'Unit 4', 'Chloe Martin', -60, 305, 2700, 'active'],
  ['Downtown Office Tower', 'Suite 100', 'Ivy Chen', -900, 195, 9400, 'active'],
  ['Downtown Office Tower', 'Suite 200', 'Raj Mehta', -400, 695, 12400, 'active'],
  ['Downtown Office Tower', 'Suite 400', 'Sofia Russo', -310, 55, 11500, 'active'],
  ['Riverside Shopping Center', 'Shop 1', 'Owen Brooks', -600, 495, 5200, 'active'],
  ['Riverside Shopping Center', 'Shop 3', 'Nina Petrova', -250, 845, 6600, 'active']
];

// property, unit, title, description, priority, status, requested by, vendor, cost, created offset
const MAINTENANCE = [
  ['Harbor View Apartments', '2B', 'No hot water', 'Water heater pilot keeps going out. Tenant has been without hot water since yesterday.', 'urgent', 'in_progress', 'Luis Romero', 'Pat Nguyen', null, -1],
  ['Harbor View Apartments', '1A', 'Bathroom fan is loud', 'Rattles when running. Probably a worn bearing.', 'low', 'open', 'Grace Kim', null, null, -6],
  ['Harbor View Apartments', null, 'Laundry room dryer not heating', 'Second dryer from the left runs but stays cold.', 'medium', 'open', null, 'Dev Patel', null, -3],
  ['Maplewood Townhomes', 'Unit 1', 'Garage door sticks halfway', 'Opens about three feet and stops. Works by hand.', 'high', 'open', 'Fatima Noor', null, null, -2],
  ['Downtown Office Tower', 'Suite 200', 'AC not cooling the east side', 'Thermostat reads 78F by mid-afternoon on the east offices.', 'high', 'in_progress', 'Raj Mehta', 'Rosa Alvarez', null, -4],
  ['Downtown Office Tower', null, 'Lobby light fixture flickering', 'Fixture nearest the elevators.', 'low', 'completed', null, 'Dev Patel', 185, -20],
  ['Riverside Shopping Center', 'Shop 1', 'Roof leak over stock room', 'Stain on the ceiling tile after last rain. Patched and sealed.', 'high', 'completed', 'Owen Brooks', null, 940, -35],
  ['Maplewood Townhomes', 'Unit 3', 'Repaint before next tenant', 'Walls and trim throughout. Unit is vacant.', 'medium', 'open', null, null, null, -8]
];

// title, stage, contact, property, unit, monthly rent, probability, close offset, priority, description
const DEALS = [
  ['Dana Whitfield - Harbor View 3A', 'application', 'Dana Whitfield', 'Harbor View Apartments', '3A', 1900, 70, 9, 'high', 'Application received; waiting on employer verification.'],
  ['Jordan Lee - Harbor View 3A', 'showing', 'Jordan Lee', 'Harbor View Apartments', '3A', 1900, 35, 14, 'medium', 'Toured Saturday. Comparing with a place in Alameda.'],
  ['Sam Okafor - 1-bed inquiry', 'inquiry', 'Sam Okafor', 'Harbor View Apartments', null, 1850, 15, 30, 'low', 'Asked about one-bedrooms coming up in the next two months.'],
  ['Priya Raman - Maplewood Unit 3', 'approval', 'Priya Raman', 'Maplewood Townhomes', 'Unit 3', 2700, 85, 5, 'high', 'Approved. Lease sent for signature; move-in after repaint.'],
  ['Elena Costa - Maplewood Unit 3', 'inquiry', 'Elena Costa', 'Maplewood Townhomes', 'Unit 3', 2700, 20, 21, 'medium', 'Web inquiry. Wants a weekday evening showing.'],
  ['Becker & Ross - Suite 300', 'showing', 'Tom Becker', 'Downtown Office Tower', 'Suite 300', 12400, 45, 28, 'high', 'Second walkthrough with their contractor booked.'],
  ['Kumo Tea House - Shop 2', 'application', 'Mei Tanaka', 'Riverside Shopping Center', 'Shop 2', 4500, 60, 18, 'medium', 'Reviewing financials. Needs a grease trap, so a build-out allowance is under discussion.'],
  ['Noah Fischer - Harbor View 3B', 'leased', 'Noah Fischer', 'Harbor View Apartments', '3B', 2600, 100, -32, 'medium', 'Signed a 12-month lease.'],
  ['Kai Anders - renewal at 3B', 'lost', 'Kai Anders', 'Harbor View Apartments', '3B', 2500, 0, -340, 'low', 'Did not renew; relocated for work.']
];

// title, priority, status, due offset, contact, deal title
const TASKS = [
  ['Call Dana\'s employer to verify income', 'high', 'pending', 1, 'Dana Whitfield', 'Dana Whitfield - Harbor View 3A'],
  ['Send renewal offer to Grace Kim (1A ends soon)', 'high', 'pending', 2, 'Grace Kim', null],
  ['Send renewal offer to Fatima Noor (Unit 1)', 'high', 'in_progress', 0, 'Fatima Noor', null],
  ['Schedule evening showing for Elena Costa', 'medium', 'pending', 3, 'Elena Costa', 'Elena Costa - Maplewood Unit 3'],
  ['Get painter quote for Maplewood Unit 3', 'medium', 'pending', -1, null, null],
  ['Confirm Suite 300 walkthrough with Becker & Ross', 'medium', 'pending', 5, 'Tom Becker', 'Becker & Ross - Suite 300'],
  ['Collect signed lease from Priya Raman', 'urgent', 'pending', 4, 'Priya Raman', 'Priya Raman - Maplewood Unit 3'],
  ['Move-in inspection for 3B', 'low', 'completed', -29, 'Noah Fischer', null]
];

// type, summary, contact, deal title, offset (days), outcome
const ACTIVITIES = [
  ['call', 'Plumber confirmed for tomorrow morning at 2B', 'Luis Romero', null, 0, 'positive'],
  ['email', 'Sent lease for signature', 'Priya Raman', 'Priya Raman - Maplewood Unit 3', -1, 'positive'],
  ['meeting', 'Showed 3A; liked the light, unsure about parking', 'Jordan Lee', 'Jordan Lee - Harbor View 3A', -2, 'neutral'],
  ['note', 'Application complete except employer verification', 'Dana Whitfield', 'Dana Whitfield - Harbor View 3A', -2, 'neutral'],
  ['call', 'Left voicemail about renewal', 'Grace Kim', null, -3, 'no_response'],
  ['meeting', 'First walkthrough of Suite 300', 'Tom Becker', 'Becker & Ross - Suite 300', -6, 'positive'],
  ['email', 'Replied to web inquiry with availability', 'Elena Costa', 'Elena Costa - Maplewood Unit 3', -4, 'neutral'],
  ['call', 'Discussed build-out allowance for the grease trap', 'Mei Tanaka', 'Kumo Tea House - Shop 2', -5, 'positive']
];

/** Insert the sample portfolio. `userId` gets the tasks and maintenance assignments. */
async function loadDemoData(db, { userId, transaction } = {}) {
  const options = { transaction };
  const find = (map, key, kind) => {
    if (key === null || key === undefined) return null;
    if (!map.has(key)) throw new Error(`Demo data refers to an unknown ${kind}: ${key}`);
    return map.get(key);
  };

  const contacts = new Map();
  for (const [name, type, companyName, position, email, phone, source] of CONTACTS) {
    const contact = await db.Contact.create({ name, type, companyName, position, email, phone, source, tags: [] }, options);
    contacts.set(name, contact.id);
  }

  const properties = new Map();
  const units = new Map();
  for (const { units: unitRows, owner, ...fields } of PROPERTIES) {
    const property = await db.Property.create({ ...fields, ownerContactId: find(contacts, owner, 'contact') }, options);
    properties.set(fields.name, property.id);
    for (const [label, bedrooms, bathrooms, squareFeet, marketRent] of unitRows) {
      const unit = await db.Unit.create({ propertyId: property.id, label, bedrooms, bathrooms, squareFeet, marketRent }, options);
      units.set(`${fields.name}/${label}`, unit.id);
    }
  }
  const unitId = (property, label) => (label ? find(units, `${property}/${label}`, 'unit') : null);

  for (const [property, label, tenant, start, end, rentAmount, status] of LEASES) {
    const tenantContactId = find(contacts, tenant, 'contact');
    await db.Lease.create({
      unitId: unitId(property, label), tenantContactId, status, rentAmount, depositAmount: rentAmount,
      startDate: date(start), endDate: end === null ? null : date(end)
    }, options);
    if (status === 'active') {
      await db.Contact.update({ type: 'tenant' }, { where: { id: tenantContactId }, ...options });
    }
  }

  for (const [property, label, title, description, priority, status, requestedBy, vendor, cost, created] of MAINTENANCE) {
    await db.MaintenanceRequest.create({
      propertyId: find(properties, property, 'property'), unitId: unitId(property, label), title, description, priority, status,
      requestedByContactId: find(contacts, requestedBy, 'contact'), vendorContactId: find(contacts, vendor, 'contact'),
      assignedUserId: status === 'open' && !vendor ? null : userId, cost,
      completedAt: status === 'completed' ? day(created + 3) : null, createdAt: day(created), updatedAt: day(created)
    }, options);
  }

  const deals = new Map();
  const dealStatus = { leased: 'won', lost: 'lost' };
  for (const [title, stage, contact, property, label, rent, probability, close, priority, description] of DEALS) {
    const deal = await db.Deal.create({
      title, stage, status: dealStatus[stage] || 'open', contactId: find(contacts, contact, 'contact'),
      propertyId: find(properties, property, 'property'), unitId: unitId(property, label),
      // A deal is worth a year of rent.
      value: rent * 12, probability, closeDate: date(close), priority, description
    }, options);
    deals.set(title, deal.id);
  }

  for (const [title, priority, status, due, contact, deal] of TASKS) {
    await db.Task.create({
      title, priority, status, dueDate: day(due), assignedUserId: userId,
      contactId: find(contacts, contact, 'contact'), dealId: find(deals, deal, 'deal'),
      completedAt: status === 'completed' ? day(due) : null
    }, options);
  }

  for (const [type, summary, contact, deal, offset, outcome] of ACTIVITIES) {
    await db.Activity.create({
      type, summary, outcome, timestamp: day(offset),
      contactId: find(contacts, contact, 'contact'), dealId: find(deals, deal, 'deal')
    }, options);
  }

  return {
    properties: PROPERTIES.length, units: units.size, contacts: CONTACTS.length, leases: LEASES.length,
    maintenance: MAINTENANCE.length, deals: DEALS.length, tasks: TASKS.length, activities: ACTIVITIES.length
  };
}

// The tables the demo data lives in. Users are never touched.
const DEMO_TABLES = ['activities', 'tasks', 'leadscores', 'deals', 'maintenance_requests', 'leases', 'units', 'properties', 'contacts'];

module.exports = { loadDemoData, DEMO_TABLES };
