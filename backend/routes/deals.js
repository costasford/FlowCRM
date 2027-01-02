const express = require('express');
const { body, param, query, validationResult } = require('express-validator');
const { Deal, Contact, Property, Unit, Task, Activity, sequelize } = require('../models');

// The leasing pipeline, in order. 'leased' and 'lost' are the two ends.
const STAGES = ['inquiry', 'showing', 'application', 'approval', 'leased', 'lost'];

// Where a deal is: the property, and the unit when one has been picked.
const WHERE = [
  { model: Property, as: 'property', attributes: ['id', 'name', 'city', 'state', 'isActive'] },
  { model: Unit, as: 'unit', attributes: ['id', 'label', 'marketRent'] }
];
const { authenticateToken, requirePermission } = require('../middleware/auth');
const { pick } = require('../middleware/cleanBody');
const { Op } = require('sequelize');
const { contains, handle, HttpError } = require('../middleware/handle');
const router = express.Router();

// The only columns a request may set.
const DEAL_FIELDS = ['title', 'description', 'contactId', 'propertyId', 'unitId', 'stage', 'value', 'probability', 'closeDate', 'status', 'priority'];

// Apply auth middleware to all routes
router.use(authenticateToken);

// Validation rules for property management deals (leases, renewals, maintenance contracts, etc.)
const dealValidation = [
  body('title')
    .trim()
    .notEmpty()
    .withMessage('Deal title is required')
    .isLength({ min: 1, max: 255 })
    .withMessage('Title must be between 1 and 255 characters'),
  body('contactId')
    .optional({ values: 'null' })
    .isUUID()
    .withMessage('Contact ID must be a valid UUID'),
  body('propertyId')
    .optional({ values: 'null' })
    .isUUID()
    .withMessage('Property ID must be a valid UUID'),
  body('unitId')
    .optional({ values: 'null' })
    .isUUID()
    .withMessage('Unit ID must be a valid UUID'),
  body('stage')
    .isIn(STAGES)
    .withMessage('Invalid stage'),
  body('value')
    .optional({ values: 'null' })
    .isDecimal({ decimal_digits: '0,2' })
    .withMessage('Value must be a valid decimal number'),
  body('probability')
    .optional({ values: 'null' })
    .isInt({ min: 0, max: 100 })
    .withMessage('Probability must be between 0 and 100'),
  body('closeDate')
    .optional({ values: 'null' })
    .isISO8601()
    .withMessage('Close date must be a valid date'),
  body('status')
    .isIn(['open', 'won', 'lost', 'on_hold'])
    .withMessage('Invalid status'),
  body('priority')
    .optional({ values: 'null' })
    .isIn(['low', 'medium', 'high', 'urgent'])
    .withMessage('Invalid priority')
];

// GET /api/deals - Get all deals with filtering and pagination
router.get('/', [
  query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
  query('search').optional().trim(),
  query('stage').optional().isIn(STAGES),
  query('status').optional().isIn(['open', 'won', 'lost', 'on_hold']),
  query('priority').optional().isIn(['low', 'medium', 'high', 'urgent']),
  query('contactId').optional().isUUID(),
  query('propertyId').optional().isUUID()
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
      stage,
      status,
      priority,
      contactId,
      propertyId
    } = req.query;

    const offset = (parseInt(page) - 1) * parseInt(limit);

    // Build where clause
    const whereClause = {};

    if (search) {
      whereClause[Op.or] = [
        { title: contains(search) },
        { description: contains(search) },
        { '$contact.name$': contains(search) },
        { '$property.name$': contains(search) }
      ];
    }

    if (stage) whereClause.stage = stage;
    if (status) whereClause.status = status;
    if (priority) whereClause.priority = priority;
    if (contactId) whereClause.contactId = contactId;
    if (propertyId) whereClause.propertyId = propertyId;

    const { count, rows: deals } = await Deal.findAndCountAll({
      where: whereClause,
      include: [
        {
          model: Contact,
          as: 'contact',
          attributes: ['id', 'name', 'email', 'phone', 'isActive']
        },
        ...WHERE
      ],
      order: [['createdAt', 'DESC'], ['id', 'ASC']],
      subQuery: false, // lets the search look at the contact and property
      limit: parseInt(limit),
      offset
    });

    res.json({
      deals,
      pagination: {
        currentPage: parseInt(page),
        totalPages: Math.ceil(count / parseInt(limit)),
        totalCount: count,
        limit: parseInt(limit)
      }
    });

  } catch (error) {
    console.error('Get deals error:', error);
    res.status(500).json({
      error: 'Failed to retrieve deals',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// GET /api/deals/pipeline - Get deals grouped by stage for Kanban board
router.get('/pipeline', async (req, res) => {
  try {
    const deals = await Deal.findAll({
      // Won and lost deals stay on the board in their own columns; only deals
      // put on hold are left off.
      where: { status: { [Op.ne]: 'on_hold' } },
      include: [
        {
          model: Contact,
          as: 'contact',
          attributes: ['id', 'name', 'email', 'isActive']
        },
        ...WHERE
      ],
      order: [['createdAt', 'DESC']]
    });

    // Group deals by stage
    const pipeline = {
      inquiry: deals.filter(deal => deal.stage === 'inquiry'),
      showing: deals.filter(deal => deal.stage === 'showing'),
      application: deals.filter(deal => deal.stage === 'application'),
      approval: deals.filter(deal => deal.stage === 'approval'),
      leased: deals.filter(deal => deal.stage === 'leased'),
      lost: deals.filter(deal => deal.stage === 'lost')
    };

    // Calculate statistics
    // Totals describe the open pipeline. The win rate is won deals out of all
    // decided deals, and null until at least one has been decided.
    const valueOf = (list) => list.reduce((sum, deal) => sum + (parseFloat(deal.value) || 0), 0);
    const openDeals = deals.filter(deal => deal.status === 'open');
    const decided = pipeline.leased.length + pipeline.lost.length;
    const stats = {
      totalDeals: openDeals.length,
      totalValue: valueOf(openDeals),
      avgDealSize: openDeals.length > 0 ? valueOf(openDeals) / openDeals.length : 0,
      wonCount: pipeline.leased.length,
      lostCount: pipeline.lost.length,
      winRate: decided > 0 ? Math.round((pipeline.leased.length / decided) * 100) : null,
      stageDistribution: Object.keys(pipeline).map(stage => ({
        stage,
        count: pipeline[stage].length,
        value: pipeline[stage].reduce((sum, deal) => sum + (parseFloat(deal.value) || 0), 0)
      }))
    };

    res.json({
      pipeline,
      stats
    });

  } catch (error) {
    console.error('Get pipeline error:', error);
    res.status(500).json({
      error: 'Failed to retrieve pipeline data',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// GET /api/deals/:id - Get single deal
router.get('/:id', [param('id').isUUID()], handle('retrieve deal', async (req, res) => {
  const deal = await Deal.findByPk(req.params.id, { include: [{ model: Contact, as: 'contact' }, ...WHERE] });
  if (!deal) throw new HttpError(404, 'Deal not found');
  res.json({ deal });
}));

// POST /api/deals - Create new deal
router.post('/', requirePermission('deals.create'), dealValidation, async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }

    const deal = await Deal.create(pick(req.body, DEAL_FIELDS));

    // Load the deal with associations
    const fullDeal = await Deal.findByPk(deal.id, {
      include: [
        {
          model: Contact,
          as: 'contact'
        },
        ...WHERE
      ]
    });

    res.status(201).json({
      message: 'Deal created successfully',
      deal: fullDeal
    });

  } catch (error) {
    console.error('Create deal error:', error);
    res.status(500).json({
      error: 'Failed to create deal',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// PUT /api/deals/:id - Update deal
router.put('/:id', requirePermission('deals.edit'), [param('id').isUUID()], dealValidation, async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }

    const { id } = req.params;
    const deal = await Deal.findByPk(id);

    if (!deal) {
      return res.status(404).json({
        error: 'Deal not found'
      });
    }

    await deal.update(pick(req.body, DEAL_FIELDS));

    // Load updated deal with associations
    const updatedDeal = await Deal.findByPk(id, {
      include: [
        {
          model: Contact,
          as: 'contact'
        },
        ...WHERE
      ]
    });

    res.json({
      message: 'Deal updated successfully',
      deal: updatedDeal
    });

  } catch (error) {
    console.error('Update deal error:', error);
    res.status(500).json({
      error: 'Failed to update deal',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// PUT /api/deals/:id/stage - Update deal stage (for Kanban drag & drop)
router.put('/:id/stage', requirePermission('deals.edit'), [
  param('id').isUUID(),
  body('stage')
    .isIn(STAGES)
    .withMessage('Invalid stage')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }

    const { id } = req.params;
    const { stage } = req.body;

    const deal = await Deal.findByPk(id);
    if (!deal) {
      return res.status(404).json({
        error: 'Deal not found'
      });
    }

    // Update status based on stage
    let status = deal.status;
    if (stage === 'leased') {
      status = 'won';
    } else if (stage === 'lost') {
      status = 'lost';
    } else if (status === 'won' || status === 'lost') {
      status = 'open'; // Reopening a closed deal
    }

    await deal.update({ stage, status });

    res.json({
      message: 'Deal stage updated successfully',
      deal
    });

  } catch (error) {
    console.error('Update deal stage error:', error);
    res.status(500).json({
      error: 'Failed to update deal stage',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// DELETE /api/deals/:id - its tasks and activities stay, with the deal's
// contact. The database would delete them too, and with them the record of calls
// and meetings.
router.delete('/:id', requirePermission('deals.delete'), [param('id').isUUID()], handle('delete deal', async (req, res) => {
  await sequelize.transaction(async (transaction) => {
    // Holding the deal stops a task or activity from being added to it midway.
    const deal = await Deal.findByPk(req.params.id, { transaction, lock: true });
    if (!deal) throw new HttpError(404, 'Deal not found');
    for (const model of [Task, Activity]) {
      // One added before the deal had a prospect names nobody; it would be lost.
      if (deal.contactId) await model.update({ contactId: deal.contactId }, { where: { dealId: deal.id, contactId: null }, transaction });
      await model.update({ dealId: null }, { where: { dealId: deal.id }, transaction });
    }
    await deal.destroy({ transaction });
  });
  res.json({ message: 'Deal deleted successfully' });
}));

module.exports = router;
