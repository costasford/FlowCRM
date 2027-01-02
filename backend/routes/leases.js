'use strict';

const express = require('express');
const { body, param, query } = require('express-validator');
const { Op } = require('sequelize');
const { Property, Unit, Lease, Contact, sequelize } = require('../models');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { pickKeeping } = require('../middleware/cleanBody');
const { HttpError, handle, paging, pagination, contains, sum } = require('../middleware/handle');
const { today, daysFromNow } = require('../config/calendar');

const router = express.Router();
router.use(authenticateToken);

// The only columns a request may set. A lease stays with its unit and tenant;
// to change either, end it and write a new one.
const NEW_LEASE_FIELDS = ['unitId', 'tenantContactId', 'startDate', 'endDate', 'rentAmount', 'depositAmount', 'status', 'notes'];
const EDIT_LEASE_FIELDS = ['startDate', 'endDate', 'rentAmount', 'depositAmount', 'status', 'notes'];

const leaseValidation = [
  body('startDate').isISO8601({ strict: true }).withMessage('Start date is required'),
  body('endDate').optional({ values: 'null' }).isISO8601({ strict: true }).withMessage('End date must be a date')
    .custom((endDate, { req }) => !req.body.startDate || endDate >= req.body.startDate)
    .withMessage('End date cannot be before the start date'),
  body('rentAmount').isFloat({ min: 0 }).withMessage('Monthly rent is required'),
  body('depositAmount').optional({ values: 'null' }).isFloat({ min: 0 }).withMessage('Deposit must be a positive amount'),
  body('status').optional({ values: 'null' }).isIn(Lease.STATUSES).withMessage('Status must be draft, active or ended')
];

const details = [
  {
    model: Unit,
    as: 'unit',
    attributes: ['id', 'label', 'propertyId', 'marketRent'],
    include: [{ model: Property, as: 'property', attributes: ['id', 'name', 'type', 'city', 'state', 'isActive'] }]
  },
  { model: Contact, as: 'tenant', attributes: ['id', 'name', 'email', 'phone', 'isActive'] }
];

/** Nobody can move into a unit that was removed, or whose property was. */
const unitMustExist = async (unitId) => {
  const unit = await Unit.findOne({
    where: { id: unitId, isActive: true },
    include: [{ model: Property, as: 'property', where: { isActive: true }, attributes: ['id'] }]
  });
  if (!unit) throw new HttpError(400, 'Unit not found');
};

/** A unit can be occupied by one lease at a time. */
const unitMustBeFree = async (unitId, exceptLeaseId, transaction) => {
  const where = { unitId, status: 'active' };
  if (exceptLeaseId) where.id = { [Op.ne]: exceptLeaseId };
  const current = await Lease.findOne({ where, include: [{ model: Contact, as: 'tenant', attributes: ['name'] }], transaction });
  if (current) {
    throw new HttpError(409, `This unit already has an active lease (${current.tenant?.name || 'another tenant'}). End it first.`);
  }
};

/** Someone with an active lease is a tenant, whatever they were before. */
const markAsTenant = (tenantContactId, transaction) =>
  Contact.update({ type: 'tenant' }, { where: { id: tenantContactId, type: { [Op.in]: ['prospect', 'other'] } }, transaction });

// GET /api/leases
router.get('/', [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('status').optional().isIn(Lease.STATUSES),
  query('propertyId').optional().isUUID(),
  query('tenantContactId').optional().isUUID(),
  query('search').optional().trim(),
  query('expiringWithinDays').optional().isInt({ min: 1, max: 730 })
], handle('retrieve leases', async (req, res) => {
  const page = paging(req.query);
  const where = {};
  if (req.query.status) where.status = req.query.status;
  if (req.query.tenantContactId) where.tenantContactId = req.query.tenantContactId;
  if (req.query.expiringWithinDays) {
    where.status = 'active';
    where.endDate = { [Op.between]: [today(), daysFromNow(Number(req.query.expiringWithinDays))] };
  }

  if (req.query.search) {
    const like = contains(req.query.search);
    where[Op.or] = [{ '$tenant.name$': like }, { '$unit.label$': like }, { '$unit.property.name$': like }];
  }

  const include = details.map((item) => ({ ...item }));
  if (req.query.propertyId) {
    include[0] = { ...include[0], where: { propertyId: req.query.propertyId } };
  }

  const { count, rows } = await Lease.findAndCountAll({
    where,
    include,
    // Active leases first, soonest to end at the top; month-to-month after.
    order: [
      [sequelize.literal(`CASE "Lease"."status" WHEN 'active' THEN 0 WHEN 'draft' THEN 1 ELSE 2 END`), 'ASC'],
      [sequelize.literal('"Lease"."endDate" IS NULL'), 'ASC'],
      ['endDate', 'ASC'],
      ['startDate', 'DESC'],
      ['id', 'ASC']
    ],
    subQuery: false, // lets the search look at the tenant, unit and property
    limit: page.limit,
    offset: page.offset,
    distinct: true
  });

  res.json({ leases: rows, pagination: pagination(page, count) });
}));

// GET /api/leases/rent-roll - every unit, who is in it, and what it brings in
router.get('/rent-roll', [query('propertyId').optional().isUUID()], handle('build the rent roll', async (req, res) => {
  const propertyWhere = { isActive: true };
  if (req.query.propertyId) propertyWhere.id = req.query.propertyId;

  const units = await Unit.findAll({
    where: { isActive: true },
    include: [
      { model: Property, as: 'property', where: propertyWhere, attributes: ['id', 'name', 'type'] },
      {
        model: Lease,
        as: 'leases',
        where: { status: 'active' },
        required: false,
        include: [{ model: Contact, as: 'tenant', attributes: ['id', 'name'] }]
      }
    ],
    order: [[{ model: Property, as: 'property' }, 'name', 'ASC'], ['label', 'ASC']]
  });

  const rows = units.map((unit) => {
    const lease = unit.leases[0] || null;
    return {
      unitId: unit.id,
      unitLabel: unit.label,
      propertyId: unit.property.id,
      propertyName: unit.property.name,
      occupied: Boolean(lease),
      leaseId: lease?.id || null,
      tenantId: lease?.tenant?.id || null,
      tenantName: lease?.tenant?.name || null,
      rentAmount: lease ? Number(lease.rentAmount) : null,
      marketRent: unit.marketRent === null ? null : Number(unit.marketRent),
      depositAmount: lease?.depositAmount == null ? null : Number(lease.depositAmount),
      leaseStart: lease?.startDate || null,
      leaseEnd: lease?.endDate || null
    };
  });

  const occupied = rows.filter((row) => row.occupied);
  const vacant = rows.filter((row) => !row.occupied);
  const monthlyRent = sum(occupied.map((row) => row.rentAmount));
  res.json({
    rows,
    totals: {
      unitCount: rows.length,
      occupiedCount: occupied.length,
      vacantCount: vacant.length,
      occupancyRate: rows.length ? Math.round((occupied.length / rows.length) * 100) : null,
      monthlyRent,
      annualRent: Math.round(monthlyRent * 12 * 100) / 100,
      // What the empty units would bring in at their asking rent.
      vacancyLoss: sum(vacant.map((row) => row.marketRent)),
      depositsHeld: sum(occupied.map((row) => row.depositAmount))
    }
  });
}));

// GET /api/leases/:id
router.get('/:id', [param('id').isUUID()], handle('retrieve the lease', async (req, res) => {
  const lease = await Lease.findByPk(req.params.id, { include: details });
  if (!lease) throw new HttpError(404, 'Lease not found');
  res.json({ lease });
}));

// POST /api/leases
router.post('/', requirePermission('leases.create'), [
  body('unitId').isUUID().withMessage('Unit is required'),
  body('tenantContactId').isUUID().withMessage('Tenant is required'),
  ...leaseValidation
], handle('create the lease', async (req, res) => {
  const data = pickKeeping(req.body, NEW_LEASE_FIELDS, ['status']);
  if (!data.status) data.status = 'active';

  await unitMustExist(data.unitId);
  if (!(await Contact.findOne({ where: { id: data.tenantContactId, isActive: true } }))) {
    throw new HttpError(400, 'Tenant contact not found');
  }

  const lease = await sequelize.transaction(async (transaction) => {
    if (data.status === 'active') {
      await unitMustBeFree(data.unitId, null, transaction);
      await markAsTenant(data.tenantContactId, transaction);
    }
    return Lease.create(data, { transaction });
  });

  res.status(201).json({
    message: 'Lease created successfully',
    lease: await Lease.findByPk(lease.id, { include: details })
  });
}));

// PUT /api/leases/:id
router.put('/:id', requirePermission('leases.edit'), [param('id').isUUID(), ...leaseValidation], handle('update the lease', async (req, res) => {
  const lease = await Lease.findByPk(req.params.id);
  if (!lease) throw new HttpError(404, 'Lease not found');
  const data = pickKeeping(req.body, EDIT_LEASE_FIELDS, ['status']);
  const starts = data.status === 'active' && lease.status !== 'active';
  if (starts) await unitMustExist(lease.unitId);

  await sequelize.transaction(async (transaction) => {
    if (starts) {
      await unitMustBeFree(lease.unitId, lease.id, transaction);
      await markAsTenant(lease.tenantContactId, transaction);
    }
    await lease.update(data, { transaction });
  });

  res.json({ message: 'Lease updated successfully', lease: await Lease.findByPk(lease.id, { include: details }) });
}));

// POST /api/leases/:id/end - the tenant has moved out; the unit is vacant again
router.post('/:id/end', requirePermission('leases.edit'), [
  param('id').isUUID(),
  body('endDate').optional({ values: 'null' }).isISO8601({ strict: true }).withMessage('End date must be a date')
], handle('end the lease', async (req, res) => {
  const lease = await Lease.findByPk(req.params.id);
  if (!lease) throw new HttpError(404, 'Lease not found');
  if (lease.status !== 'active') throw new HttpError(409, 'Only an active lease can be ended');

  // The day it actually ended: the date given, or today if the lease was
  // open-ended or due to run past today.
  let endDate = req.body.endDate || lease.endDate;
  if (!req.body.endDate && (!endDate || endDate > today())) endDate = today();
  if (endDate < lease.startDate) throw new HttpError(400, 'End date cannot be before the start date');

  await lease.update({ status: 'ended', endDate });
  res.json({ message: 'Lease ended', lease: await Lease.findByPk(lease.id, { include: details }) });
}));

// DELETE /api/leases/:id - only a draft; a lease that ran is a record to keep
router.delete('/:id', requirePermission('leases.delete'), [param('id').isUUID()], handle('delete the lease', async (req, res) => {
  const lease = await Lease.findByPk(req.params.id);
  if (!lease) throw new HttpError(404, 'Lease not found');
  if (lease.status !== 'draft') {
    throw new HttpError(409, 'Only a draft lease can be deleted. End an active lease instead.');
  }
  await lease.destroy();
  res.json({ message: 'Lease deleted successfully' });
}));

module.exports = router;
