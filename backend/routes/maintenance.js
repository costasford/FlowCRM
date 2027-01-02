'use strict';

const express = require('express');
const { body, param, query } = require('express-validator');
const { Op } = require('sequelize');
const { Property, Unit, Contact, User, MaintenanceRequest, sequelize } = require('../models');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { pickKeeping } = require('../middleware/cleanBody');
const { HttpError, handle, paging, pagination, contains } = require('../middleware/handle');

const router = express.Router();
router.use(authenticateToken);

// The only columns a request may set.
const REQUEST_FIELDS = [
  'propertyId', 'unitId', 'title', 'description', 'priority', 'status',
  'requestedByContactId', 'vendorContactId', 'assignedUserId', 'cost'
];
const { PRIORITIES, STATUSES } = MaintenanceRequest;

const optionalId = (field, label) =>
  body(field).optional({ values: 'null' }).isUUID().withMessage(`${label} is not valid`);

const requestValidation = [
  body('propertyId').isUUID().withMessage('Property is required'),
  optionalId('unitId', 'Unit'),
  body('title').trim().notEmpty().withMessage('Title is required').isLength({ max: 255 }),
  body('priority').optional({ values: 'null' }).isIn(PRIORITIES).withMessage('Invalid priority'),
  body('status').optional({ values: 'null' }).isIn(STATUSES).withMessage('Invalid status'),
  optionalId('requestedByContactId', 'Requester'),
  optionalId('vendorContactId', 'Vendor'),
  optionalId('assignedUserId', 'Assignee'),
  body('cost').optional({ values: 'null' }).isFloat({ min: 0 }).withMessage('Cost must be a positive amount')
];

const details = [
  { model: Property, as: 'property', attributes: ['id', 'name', 'isActive'] },
  { model: Unit, as: 'unit', attributes: ['id', 'label'] },
  { model: Contact, as: 'requestedBy', attributes: ['id', 'name', 'phone', 'isActive'] },
  { model: Contact, as: 'vendor', attributes: ['id', 'name', 'phone', 'companyName', 'isActive'] },
  { model: User, as: 'assignedUser', attributes: ['id', 'name'] }
];

/**
 * Every record the request points at must exist. On an update, `current` is the
 * saved request: links that are not changing are not checked again, so a vendor
 * who has since been deleted does not stop the job from being completed. The
 * place is checked again when finished work is reopened, because a property can
 * be removed once its requests are closed.
 */
const checkLinks = async (data, current = {}) => {
  const changed = (field) => data[field] && data[field] !== current[field];
  const isOpen = (status) => !['completed', 'cancelled'].includes(status);
  const reopened = Boolean(current.id) && !isOpen(current.status) && isOpen(data.status || current.status);
  const checkPlace = reopened || changed('propertyId') || changed('unitId');
  if (checkPlace && !(await Property.findOne({ where: { id: data.propertyId, isActive: true } }))) {
    throw new HttpError(400, 'Property not found');
  }
  const unitId = data.unitId === undefined ? current.unitId : data.unitId;
  if (unitId && checkPlace && !(await Unit.findOne({ where: { id: unitId, propertyId: data.propertyId, isActive: true } }))) {
    throw new HttpError(400, 'That unit is not part of this property');
  }
  for (const field of ['requestedByContactId', 'vendorContactId']) {
    if (changed(field) && !(await Contact.findOne({ where: { id: data[field], isActive: true } }))) {
      throw new HttpError(400, 'Contact not found');
    }
  }
  if (changed('assignedUserId') && !(await User.findOne({ where: { id: data.assignedUserId, isActive: true } }))) {
    throw new HttpError(400, 'Assignee not found');
  }
};

/** Stamp the time a request is completed; clear it if the request is reopened. */
const completion = (status, current) => {
  if (status === 'completed') return current?.completedAt || new Date();
  return null;
};

// GET /api/maintenance
router.get('/', [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('status').optional().isIn([...STATUSES, 'active']),
  query('priority').optional().isIn(PRIORITIES),
  query('propertyId').optional().isUUID(),
  query('contactId').optional().isUUID(), // who reported it, or the vendor
  query('search').optional().trim()
], handle('retrieve maintenance requests', async (req, res) => {
  const page = paging(req.query);
  const where = {};
  // 'active' is shorthand for everything still to be done.
  if (req.query.status === 'active') where.status = { [Op.in]: ['open', 'in_progress'] };
  else if (req.query.status) where.status = req.query.status;
  if (req.query.priority) where.priority = req.query.priority;
  if (req.query.propertyId) where.propertyId = req.query.propertyId;
  if (req.query.contactId) {
    // Under Op.and, because the search below uses Op.or for itself.
    where[Op.and] = [{ [Op.or]: [{ requestedByContactId: req.query.contactId }, { vendorContactId: req.query.contactId }] }];
  }
  if (req.query.search) {
    const like = contains(req.query.search);
    where[Op.or] = [
      { title: like }, { description: like }, { '$property.name$': like }, { '$unit.label$': like }, { '$vendor.name$': like }
    ];
  }

  const { count, rows } = await MaintenanceRequest.findAndCountAll({
    where,
    include: details,
    // Work still to do first, most urgent at the top, oldest first within that.
    order: [
      [sequelize.literal(`CASE "MaintenanceRequest"."status" WHEN 'open' THEN 0 WHEN 'in_progress' THEN 0 ELSE 1 END`), 'ASC'],
      [sequelize.literal(`CASE "MaintenanceRequest"."priority" WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END`), 'ASC'],
      ['createdAt', 'ASC'],
      ['id', 'ASC']
    ],
    subQuery: false, // lets the search look at the property, unit and vendor
    limit: page.limit,
    offset: page.offset,
    distinct: true
  });

  res.json({ requests: rows, pagination: pagination(page, count) });
}));

// GET /api/maintenance/:id
router.get('/:id', [param('id').isUUID()], handle('retrieve the maintenance request', async (req, res) => {
  const request = await MaintenanceRequest.findByPk(req.params.id, { include: details });
  if (!request) throw new HttpError(404, 'Maintenance request not found');
  res.json({ request });
}));

// POST /api/maintenance
router.post('/', requirePermission('maintenance.create'), requestValidation, handle('create the maintenance request', async (req, res) => {
  const data = pickKeeping(req.body, REQUEST_FIELDS, ['priority', 'status']);
  await checkLinks(data);
  const request = await MaintenanceRequest.create({ ...data, completedAt: completion(data.status) });
  res.status(201).json({
    message: 'Maintenance request created successfully',
    request: await MaintenanceRequest.findByPk(request.id, { include: details })
  });
}));

// PUT /api/maintenance/:id
router.put('/:id', requirePermission('maintenance.edit'), [param('id').isUUID(), ...requestValidation], handle('update the maintenance request', async (req, res) => {
  const request = await MaintenanceRequest.findByPk(req.params.id);
  if (!request) throw new HttpError(404, 'Maintenance request not found');
  const data = pickKeeping(req.body, REQUEST_FIELDS, ['priority', 'status']);
  await checkLinks(data, request);
  await request.update({ ...data, completedAt: completion(data.status || request.status, request) });
  res.json({
    message: 'Maintenance request updated successfully',
    request: await MaintenanceRequest.findByPk(request.id, { include: details })
  });
}));

// DELETE /api/maintenance/:id
router.delete('/:id', requirePermission('maintenance.delete'), [param('id').isUUID()], handle('delete the maintenance request', async (req, res) => {
  const request = await MaintenanceRequest.findByPk(req.params.id);
  if (!request) throw new HttpError(404, 'Maintenance request not found');
  await request.destroy();
  res.json({ message: 'Maintenance request deleted successfully' });
}));

module.exports = router;
