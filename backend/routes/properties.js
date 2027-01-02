'use strict';

const express = require('express');
const { body, param, query } = require('express-validator');
const { Op } = require('sequelize');
const { Property, Unit, Lease, Contact, Deal, MaintenanceRequest } = require('../models');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { pickKeeping } = require('../middleware/cleanBody');
const { HttpError, handle, paging, pagination, contains, mustBeFree, sum } = require('../middleware/handle');
const { today, daysFromNow } = require('../config/calendar');

const router = express.Router();
router.use(authenticateToken);

// The only columns a request may set.
const PROPERTY_FIELDS = ['name', 'type', 'addressLine1', 'addressLine2', 'city', 'state', 'postalCode', 'ownerContactId', 'notes'];
const OPEN_MAINTENANCE = { status: { [Op.in]: ['open', 'in_progress'] } };

const text = (field, max) =>
  body(field).optional({ values: 'null' }).isLength({ max }).withMessage(`${field} must be at most ${max} characters`);

const propertyValidation = [
  body('name').trim().notEmpty().withMessage('Property name is required').isLength({ max: 255 }),
  body('type').optional({ values: 'null' }).isIn(Property.TYPES).withMessage('Type must be residential, commercial or mixed'),
  text('addressLine1', 255),
  text('addressLine2', 255),
  text('city', 100),
  text('state', 100),
  text('postalCode', 20),
  body('ownerContactId').optional({ values: 'null' }).isUUID().withMessage('Owner must be a valid contact')
];

// Units of a property, each with its active lease (if any).
const unitsWithActiveLease = (leaseAttributes = ['id', 'rentAmount', 'startDate', 'endDate']) => ({
  model: Unit,
  as: 'units',
  where: { isActive: true },
  required: false,
  include: [{
    model: Lease,
    as: 'leases',
    where: { status: 'active' },
    required: false,
    attributes: leaseAttributes,
    include: [{ model: Contact, as: 'tenant', attributes: ['id', 'name', 'email', 'phone'] }]
  }]
});

/** Occupancy and rent for a property loaded with unitsWithActiveLease. */
const occupancy = (units) => {
  const occupied = units.filter((unit) => unit.leases.length > 0);
  return {
    unitCount: units.length,
    occupiedCount: occupied.length,
    vacantCount: units.length - occupied.length,
    occupancyRate: units.length ? Math.round((occupied.length / units.length) * 100) : null,
    monthlyRent: sum(occupied.map((unit) => unit.leases[0].rentAmount))
  };
};

/** Replace each unit's leases array (zero or one entry) with `activeLease`. */
const withActiveLease = (unit) => {
  const { leases, ...rest } = unit;
  return { ...rest, activeLease: leases[0] || null };
};

const ownerMustExist = async (ownerContactId) => {
  if (ownerContactId && !(await Contact.findOne({ where: { id: ownerContactId, isActive: true } }))) {
    throw new HttpError(400, 'Owner contact not found');
  }
};

// GET /api/properties
router.get('/', [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('search').optional().trim(),
  query('type').optional().isIn(Property.TYPES),
  query('ownerContactId').optional().isUUID()
], handle('retrieve properties', async (req, res) => {
  const page = paging(req.query);
  const where = { isActive: true };
  if (req.query.type) where.type = req.query.type;
  if (req.query.ownerContactId) where.ownerContactId = req.query.ownerContactId;
  if (req.query.search) {
    const like = contains(req.query.search);
    where[Op.or] = [{ name: like }, { addressLine1: like }, { city: like }, { state: like }];
  }

  // Page first, then load the units of that page, so the page size counts
  // properties and not joined rows.
  const { count, rows } = await Property.findAndCountAll({
    where,
    include: [{ model: Contact, as: 'owner', attributes: ['id', 'name'] }],
    order: [['name', 'ASC'], ['id', 'ASC']],
    limit: page.limit,
    offset: page.offset
  });
  const ids = rows.map((property) => property.id);
  const units = await Unit.findAll({
    where: { propertyId: ids, isActive: true },
    include: [{ model: Lease, as: 'leases', where: { status: 'active' }, required: false, attributes: ['id', 'rentAmount'] }]
  });
  const openRequests = await MaintenanceRequest.count({
    where: { propertyId: ids, ...OPEN_MAINTENANCE },
    group: ['propertyId']
  });
  const openByProperty = Object.fromEntries(openRequests.map((row) => [row.propertyId, Number(row.count)]));

  res.json({
    properties: rows.map((property) => ({
      ...property.toJSON(),
      stats: {
        ...occupancy(units.filter((unit) => unit.propertyId === property.id)),
        openMaintenanceCount: openByProperty[property.id] || 0
      }
    })),
    pagination: pagination(page, count)
  });
}));

// GET /api/properties/summary - the whole portfolio in a few numbers
router.get('/summary', handle('retrieve the portfolio summary', async (req, res) => {
  const properties = await Property.findAll({
    where: { isActive: true },
    attributes: ['id'],
    include: [unitsWithActiveLease(['id', 'rentAmount', 'endDate'])]
  });
  const units = properties.flatMap((property) => property.units);
  const expiring = units.filter((unit) => {
    const end = unit.leases[0]?.endDate;
    return end && end >= today() && end <= daysFromNow(60);
  });
  const openMaintenanceCount = await MaintenanceRequest.count({
    where: OPEN_MAINTENANCE,
    include: [{ model: Property, as: 'property', where: { isActive: true }, attributes: [] }]
  });

  res.json({
    summary: {
      propertyCount: properties.length,
      ...occupancy(units),
      leasesExpiringSoon: expiring.length,
      openMaintenanceCount
    }
  });
}));

// GET /api/properties/:id
router.get('/:id', [param('id').isUUID()], handle('retrieve the property', async (req, res) => {
  const property = await Property.findOne({
    where: { id: req.params.id, isActive: true },
    include: [
      { model: Contact, as: 'owner', attributes: ['id', 'name', 'email', 'phone', 'companyName'] },
      unitsWithActiveLease()
    ],
    order: [[{ model: Unit, as: 'units' }, 'label', 'ASC']]
  });
  if (!property) throw new HttpError(404, 'Property not found');

  const maintenanceRequests = await MaintenanceRequest.findAll({
    where: { propertyId: property.id, ...OPEN_MAINTENANCE },
    include: [{ model: Unit, as: 'unit', attributes: ['id', 'label'] }],
    order: [['createdAt', 'DESC']]
  });

  const data = property.toJSON();
  res.json({
    property: {
      ...data,
      units: data.units.map(withActiveLease),
      maintenanceRequests,
      stats: { ...occupancy(data.units), openMaintenanceCount: maintenanceRequests.length }
    }
  });
}));

// POST /api/properties
router.post('/', requirePermission('properties.create'), propertyValidation, handle('create the property', async (req, res) => {
  await ownerMustExist(req.body.ownerContactId);
  const property = await Property.create(pickKeeping(req.body, PROPERTY_FIELDS, ['type']));
  res.status(201).json({ message: 'Property created successfully', property });
}));

// PUT /api/properties/:id
router.put('/:id', requirePermission('properties.edit'), [param('id').isUUID()], propertyValidation, handle('update the property', async (req, res) => {
  const property = await Property.findOne({ where: { id: req.params.id, isActive: true } });
  if (!property) throw new HttpError(404, 'Property not found');
  await ownerMustExist(req.body.ownerContactId);
  await property.update(pickKeeping(req.body, PROPERTY_FIELDS, ['type']));
  res.json({ message: 'Property updated successfully', property });
}));

// DELETE /api/properties/:id - hidden, not erased, so past leases keep their history
router.delete('/:id', requirePermission('properties.delete'), [param('id').isUUID()], handle('delete the property', async (req, res) => {
  const property = await Property.findOne({ where: { id: req.params.id, isActive: true } });
  if (!property) throw new HttpError(404, 'Property not found');

  const leases = (status) => Lease.count({
    where: { status },
    include: [{ model: Unit, as: 'unit', where: { propertyId: property.id }, attributes: [] }]
  });
  mustBeFree('This property still has', {
    'active lease': await leases('active'),
    'draft lease': await leases('draft'),
    'open deal': await Deal.count({ where: { propertyId: property.id, status: 'open' } }),
    'open maintenance request': await MaintenanceRequest.count({ where: { propertyId: property.id, ...OPEN_MAINTENANCE } })
  }, 'Close them first.');

  await property.update({ isActive: false });
  res.json({ message: 'Property deleted successfully' });
}));

module.exports = router;
