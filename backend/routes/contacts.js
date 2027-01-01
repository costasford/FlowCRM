const express = require('express');
const { body, param, query, validationResult } = require('express-validator');
const { Contact, Lease, LeadScore, Property } = require('../models');
const { emailRule } = require('../config/account');
const { contains, handle, HttpError, mustBeFree } = require('../middleware/handle');
const { pickKeeping } = require('../middleware/cleanBody');
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { Op } = require('sequelize');
const router = express.Router();

// Apply auth middleware to all routes
router.use(authenticateToken);

// The only columns a request may set.
const CONTACT_FIELDS = ['name', 'email', 'phone', 'type', 'companyName', 'position', 'source', 'tags', 'notes', 'lastContacted'];
const CONTACT_TYPES = ['prospect', 'tenant', 'owner', 'vendor', 'other'];

// Validation rules
const contactValidation = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Name is required')
    .isLength({ min: 1, max: 255 })
    .withMessage('Name must be between 1 and 255 characters'),
  emailRule(body('email').optional({ values: 'null' })),
  body('phone')
    .optional({ values: 'null' })
    .isLength({ max: 20 })
    .withMessage('Phone number must be less than 20 characters'),
  body('type')
    .optional({ values: 'null' })
    .isIn(CONTACT_TYPES)
    .withMessage('Type must be prospect, tenant, owner, vendor or other'),
  body('companyName')
    .optional({ values: 'null' })
    .isLength({ max: 255 })
    .withMessage('Company name must be less than 255 characters'),
  body('tags')
    .optional({ values: 'null' })
    .isArray()
    .withMessage('Tags must be an array'),
  body('source')
    .optional({ values: 'null' })
    .isIn(['website', 'referral', 'social_media', 'cold_outreach', 'event', 'advertisement', 'other'])
    .withMessage('Invalid source value'),
  body('position')
    .optional({ values: 'null' })
    .isLength({ max: 100 })
    .withMessage('Position must be less than 100 characters')
];

// GET /api/contacts - Get all contacts with filtering and pagination
router.get('/', [
  query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
  query('search').optional().trim(),
  query('type').optional().isIn(CONTACT_TYPES),
  query('source').optional().isIn(['website', 'referral', 'social_media', 'cold_outreach', 'event', 'advertisement', 'other']),
  query('tags').optional(),
  query('sort').optional().isIn(['name', 'createdAt'])
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }

    const {
      page = 1,
      limit = 20,
      search,
      type,
      source,
      tags
    } = req.query;

    const offset = (parseInt(page) - 1) * parseInt(limit);

    // Build where clause
    const whereClause = { isActive: true };

    if (search) {
      whereClause[Op.or] = [
        { name: contains(search) },
        { email: contains(search) },
        { phone: contains(search) },
        { companyName: contains(search) }
      ];
    }

    if (type) {
      whereClause.type = type;
    }

    if (source) {
      whereClause.source = source;
    }

    if (tags) {
      const tagArray = Array.isArray(tags) ? tags : [tags];
      whereClause.tags = { [Op.overlap]: tagArray };
    }

    const { count, rows: contacts } = await Contact.findAndCountAll({
      where: whereClause,
      include: [
        {
          model: LeadScore,
          as: 'leadScore',
          attributes: ['score']
        }
      ],
      // By name, or newest first for the dashboard's recent contacts.
      order: [req.query.sort === 'createdAt' ? ['createdAt', 'DESC'] : ['name', 'ASC'], ['id', 'ASC']],
      limit: parseInt(limit),
      offset
    });

    res.json({
      contacts,
      pagination: {
        currentPage: parseInt(page),
        totalPages: Math.ceil(count / parseInt(limit)),
        totalCount: count,
        limit: parseInt(limit)
      }
    });

  } catch (error) {
    console.error('Get contacts error:', error);
    res.status(500).json({
      error: 'Failed to retrieve contacts',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// GET /api/contacts/:id - Get single contact
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const contact = await Contact.findOne({
      where: { id, isActive: true },
      include: [
        {
          model: LeadScore,
          as: 'leadScore'
        }
      ]
    });

    if (!contact) {
      return res.status(404).json({
        error: 'Contact not found'
      });
    }

    res.json({ contact });

  } catch (error) {
    console.error('Get contact error:', error);
    res.status(500).json({
      error: 'Failed to retrieve contact',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// POST /api/contacts - Create new contact
router.post('/', requirePermission('contacts.create'), contactValidation, async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }

    const contactData = {
      ...pickKeeping(req.body, CONTACT_FIELDS, ['type']),
      tags: req.body.tags || []
    };

    const contact = await Contact.create(contactData);

    // Load the contact with associations
    const fullContact = await Contact.findByPk(contact.id, {
      include: []
    });

    res.status(201).json({
      message: 'Contact created successfully',
      contact: fullContact
    });

  } catch (error) {
    console.error('Create contact error:', error);
    res.status(500).json({
      error: 'Failed to create contact',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// PUT /api/contacts/:id - Update contact
router.put('/:id', requirePermission('contacts.edit'), contactValidation, async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }

    const { id } = req.params;

    const contact = await Contact.findOne({
      where: { id, isActive: true }
    });

    if (!contact) {
      return res.status(404).json({
        error: 'Contact not found'
      });
    }

    await contact.update(pickKeeping(req.body, CONTACT_FIELDS, ['type', 'tags']));

    // Load updated contact with associations
    const updatedContact = await Contact.findByPk(id, {
      include: [
        {
          model: LeadScore,
          as: 'leadScore'
        }
      ]
    });

    res.json({
      message: 'Contact updated successfully',
      contact: updatedContact
    });

  } catch (error) {
    console.error('Update contact error:', error);
    res.status(500).json({
      error: 'Failed to update contact',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// DELETE /api/contacts/:id - hidden, not erased, so past records keep the name.
// Someone who still rents from you or owns one of your properties must stay.
router.delete('/:id', requirePermission('contacts.delete'), [param('id').isUUID()], handle('delete contact', async (req, res) => {
  const contact = await Contact.findOne({ where: { id: req.params.id, isActive: true } });
  if (!contact) throw new HttpError(404, 'Contact not found');

  mustBeFree(`${contact.name} still has`, {
    'active lease': await Lease.count({ where: { tenantContactId: contact.id, status: 'active' } }),
    'draft lease': await Lease.count({ where: { tenantContactId: contact.id, status: 'draft' } }),
    property: await Property.count({ where: { ownerContactId: contact.id, isActive: true } })
  }, 'End the lease or change the owner first.');

  await contact.update({ isActive: false });
  res.json({ message: 'Contact deleted successfully' });
}));

module.exports = router;