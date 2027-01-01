'use strict';

const express = require('express');
const { body, param, query } = require('express-validator');
const { Op, fn, col, where: sqlWhere } = require('sequelize');
const { Property, Unit, Lease, Contact } = require('../models');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { pick } = require('../middleware/cleanBody');
const { HttpError, handle } = require('../middleware/handle');

const router = express.Router();
router.use(authenticateToken);

// The only columns a request may set. A unit cannot move to another property.
const UNIT_FIELDS = ['label', 'bedrooms', 'bathrooms', 'squareFeet', 'marketRent', 'notes'];

const unitValidation = [
  body('label').trim().notEmpty().withMessage('Unit label is required').isLength({ max: 50 }),
  body('bedrooms').optional({ values: 'null' }).isInt({ min: 0, max: 50 }).withMessage('Bedrooms must be a whole number'),
  body('bathrooms').optional({ values: 'null' }).isFloat({ min: 0, max: 50 }).withMessage('Bathrooms must be a number'),
  body('squareFeet').optional({ values: 'null' }).isInt({ min: 0 }).withMessage('Square feet must be a whole number'),
  body('marketRent').optional({ values: 'null' }).isFloat({ min: 0 }).withMessage('Market rent must be a positive amount')
];

const activeLease = {
  model: Lease,
  as: 'leases',
  where: { status: 'active' },
  required: false,
  attributes: ['id', 'rentAmount', 'startDate', 'endDate'],
  include: [{ model: Contact, as: 'tenant', attributes: ['id', 'name'] }]
};

const present = (unit) => {
  const { leases, ...rest } = unit.toJSON();
  return { ...rest, activeLease: leases ? leases[0] || null : undefined };
};

/** "4B" and "4b" are the same unit. */
const labelTaken = async (propertyId, label, exceptId) => {
  const where = {
    propertyId,
    isActive: true,
    [Op.and]: sqlWhere(fn('LOWER', col('label')), label.toLowerCase())
  };
  if (exceptId) where.id = { [Op.ne]: exceptId };
  return (await Unit.count({ where })) > 0;
};

// GET /api/units?propertyId=&vacant=true
router.get('/', [
  query('propertyId').optional().isUUID(),
  query('vacant').optional().isBoolean()
], handle('retrieve units', async (req, res) => {
  const where = { isActive: true };
  if (req.query.propertyId) where.propertyId = req.query.propertyId;

  const units = await Unit.findAll({
    where,
    include: [
      { model: Property, as: 'property', where: { isActive: true }, attributes: ['id', 'name', 'type'] },
      activeLease
    ],
    order: [[{ model: Property, as: 'property' }, 'name', 'ASC'], ['label', 'ASC']]
  });

  const onlyVacant = req.query.vacant === 'true';
  res.json({ units: units.map(present).filter((unit) => !onlyVacant || !unit.activeLease) });
}));

// POST /api/units
router.post('/', requirePermission('units.create'), [
  body('propertyId').isUUID().withMessage('Property is required'),
  ...unitValidation
], handle('create the unit', async (req, res) => {
  const property = await Property.findOne({ where: { id: req.body.propertyId, isActive: true } });
  if (!property) throw new HttpError(400, 'Property not found');
  if (await labelTaken(property.id, req.body.label)) {
    throw new HttpError(409, `${property.name} already has a unit called "${req.body.label}"`);
  }

  const unit = await Unit.create({ ...pick(req.body, UNIT_FIELDS), propertyId: property.id });
  res.status(201).json({ message: 'Unit created successfully', unit });
}));

// PUT /api/units/:id
router.put('/:id', requirePermission('units.edit'), [param('id').isUUID(), ...unitValidation], handle('update the unit', async (req, res) => {
  const unit = await Unit.findOne({ where: { id: req.params.id, isActive: true } });
  if (!unit) throw new HttpError(404, 'Unit not found');
  if (await labelTaken(unit.propertyId, req.body.label, unit.id)) {
    throw new HttpError(409, `This property already has a unit called "${req.body.label}"`);
  }

  await unit.update(pick(req.body, UNIT_FIELDS));
  res.json({ message: 'Unit updated successfully', unit });
}));

// DELETE /api/units/:id - hidden, not erased, so ended leases keep their unit
router.delete('/:id', requirePermission('units.delete'), [param('id').isUUID()], handle('delete the unit', async (req, res) => {
  const unit = await Unit.findOne({ where: { id: req.params.id, isActive: true } });
  if (!unit) throw new HttpError(404, 'Unit not found');
  if (await Lease.count({ where: { unitId: unit.id, status: 'active' } })) {
    throw new HttpError(409, 'This unit has an active lease. End the lease first.');
  }

  await unit.update({ isActive: false });
  res.json({ message: 'Unit deleted successfully' });
}));

module.exports = router;
