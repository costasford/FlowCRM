'use strict';

const express = require('express');
const bcrypt = require('bcryptjs');
const { body, param, query } = require('express-validator');
const { Op } = require('sequelize');
const { User, sequelize } = require('../models');
const { authenticateToken, requireManagerOrAdmin, requireAdmin } = require('../middleware/auth');
const { HttpError, handle, paging, pagination, contains } = require('../middleware/handle');
const { pickKeeping } = require('../middleware/cleanBody');
const { currentPasswordLimit } = require('../middleware/limits');
const { ROLES, DEFAULT_ROLE } = require('../config/permissions');
const { PASSWORD_SALT_ROUNDS, passwordRule, emailRule } = require('../config/account');
const { createToken, endSessions } = require('../config/session');

const router = express.Router();
router.use(authenticateToken);

// What people may change about themselves, and what an admin may change about
// someone else. Nobody can change their own role or switch themselves off, so
// there is always at least one working admin.
const OWN_FIELDS = ['name', 'email', 'password'];
const ADMIN_FIELDS = [...OWN_FIELDS, 'role', 'isActive'];

// The public demo login (see DEMO_ACCOUNT_EMAIL in .env.example). Anyone can
// sign in as it, so nobody signed in as it may change it: a new password would
// lock everyone else out, and a new name would be shown to every visitor.
const isDemoAccount = (user) =>
  Boolean(process.env.DEMO_ACCOUNT_EMAIL) &&
  user.email.toLowerCase() === process.env.DEMO_ACCOUNT_EMAIL.toLowerCase();

// Lowercased, because the same id in capitals is the same person, and the
// routes below compare it with the id of whoever is asking.
const validId = param('id').isUUID().withMessage('Invalid user').toLowerCase();
const nameRule = (chain) => chain
  .trim().notEmpty().withMessage('Name is required')
  .isLength({ max: 255 }).withMessage('Name must be between 1 and 255 characters');
const roleRule = body('role').optional({ values: 'null' }).isIn(ROLES).withMessage(`Role must be one of: ${ROLES.join(', ')}`);

const emailMustBeFree = async (email, exceptId) => {
  const where = { email };
  if (exceptId) where.id = { [Op.ne]: exceptId };
  if (await User.count({ where })) throw new HttpError(409, 'User with this email already exists');
};

const findUser = async (id) => {
  const user = await User.scope('withSecrets').findByPk(id);
  if (!user) throw new HttpError(404, 'User not found');
  return user;
};

/**
 * Runs `change(user, transaction)` while nobody else can alter that user or the
 * person asking. Who is asking is checked again once both are held: two admins
 * switching each other off at the same moment must not both succeed, and an
 * ended session must not finish what it started. Both rows are taken in one
 * query, always in the same order, so two changes cannot block each other.
 * Without an `id`, only the person asking is held and `user` is undefined.
 */
const changeUser = (req, id, change) => sequelize.transaction(async (transaction) => {
  const people = await User.scope('withSecrets').findAll({
    where: { id: [req.user.id, id].filter(Boolean) }, order: [['id', 'ASC']], transaction, lock: true
  });
  const asking = people.find((person) => person.id === req.user.id);
  const user = people.find((person) => person.id === id);
  if (!asking?.isActive || asking.sessionVersion !== req.user.sessionVersion) {
    throw new HttpError(401, 'Your session has ended. Please sign in again.');
  }
  if (asking !== user && asking.role !== 'admin') throw new HttpError(403, 'Insufficient permissions.');
  if (id && !user) throw new HttpError(404, 'User not found');
  return change(user, transaction);
});

// GET /api/users - managers and admins
router.get('/', requireManagerOrAdmin, [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('search').optional().trim(),
  query('role').optional().isIn(ROLES),
  query('isActive').optional().isBoolean()
], handle('retrieve users', async (req, res) => {
  const page = paging(req.query);
  const where = {};
  if (req.query.search) {
    where[Op.or] = [{ name: contains(req.query.search) }, { email: contains(req.query.search) }];
  }
  if (req.query.role) where.role = req.query.role;
  if (req.query.isActive !== undefined) where.isActive = req.query.isActive === 'true';

  const { count, rows } = await User.findAndCountAll({
    where,
    order: [['isActive', 'DESC'], ['name', 'ASC'], ['id', 'ASC']],
    limit: page.limit,
    offset: page.offset
  });
  res.json({ users: rows, pagination: pagination(page, count) });
}));

// GET /api/users/me
router.get('/me', handle('retrieve user profile', async (req, res) => {
  res.json({ user: req.user });
}));

// GET /api/users/:id - managers and admins
router.get('/:id', requireManagerOrAdmin, [validId], handle('retrieve user', async (req, res) => {
  res.json({ user: await findUser(req.params.id) });
}));

// POST /api/users - admins
router.post('/', requireAdmin, [
  nameRule(body('name')),
  emailRule(body('email')),
  roleRule,
  passwordRule(body('password'))
], handle('create user', async (req, res) => {
  const { name, email, password } = req.body;
  await emailMustBeFree(email);
  const passwordHash = await bcrypt.hash(password, PASSWORD_SALT_ROUNDS);
  const user = await changeUser(req, null, (_, transaction) =>
    User.create({ name, email, role: req.body.role || DEFAULT_ROLE, passwordHash }, { transaction }));
  res.status(201).json({ message: 'User created successfully', user });
}));

// PUT /api/users/:id - yourself, or anyone if you are an admin
router.put('/:id', currentPasswordLimit, [
  validId,
  nameRule(body('name').optional({ values: 'undefined' })),
  emailRule(body('email').optional({ values: 'undefined' })),
  roleRule,
  passwordRule(body('password').optional({ values: 'null' })),
  body('isActive').optional({ values: 'null' }).isBoolean({ strict: true }).withMessage('isActive must be a boolean')
], handle('update user', async (req, res) => {
  const isSelf = req.user.id === req.params.id;
  if (!isSelf && req.user.role !== 'admin') {
    throw new HttpError(403, 'You can only update your own profile');
  }

  const before = await findUser(req.params.id);
  if (isSelf && isDemoAccount(before)) {
    throw new HttpError(403, 'The demo account cannot be changed');
  }

  const { password, ...changes } = pickKeeping(req.body, isSelf ? OWN_FIELDS : ADMIN_FIELDS, ['password', 'role', 'isActive']);
  const changesEmail = changes.email !== undefined && changes.email !== before.email;

  // Changing your own password or email needs your current password, so a
  // borrowed session or a stolen token is not enough to take the account.
  if (isSelf && (password || changesEmail)) {
    const current = req.body.currentPassword;
    if (typeof current !== 'string' || !(await bcrypt.compare(current, before.passwordHash))) {
      throw new HttpError(400, 'Current password is incorrect');
    }
  }
  if (changesEmail) await emailMustBeFree(changes.email, before.id);

  // Hashing is slow on purpose, so it is done before the row is held.
  if (password) changes.passwordHash = await bcrypt.hash(password, PASSWORD_SALT_ROUNDS);

  const user = await changeUser(req, req.params.id, (current, transaction) => {
    // Either way, whoever is still signed in with the old access is signed out.
    const locksOut = password || (changes.isActive === false && current.isActive);
    return current.update({ ...changes, ...(locksOut && endSessions(current)) }, { transaction });
  });
  res.json({
    message: 'User updated successfully',
    user,
    // The person who changed their own password stays signed in here.
    ...(isSelf && password && { token: createToken(user) })
  });
}));

// PUT /api/users/:id/deactivate - admins
router.put('/:id/deactivate', requireAdmin, [validId], handle('deactivate user', async (req, res) => {
  if (req.user.id === req.params.id) throw new HttpError(400, 'You cannot deactivate your own account');
  const user = await changeUser(req, req.params.id, (current, transaction) =>
    current.update({ isActive: false, ...endSessions(current) }, { transaction }));
  res.json({ message: 'User deactivated successfully', user });
}));

// PUT /api/users/:id/activate - admins
router.put('/:id/activate', requireAdmin, [validId], handle('activate user', async (req, res) => {
  const user = await changeUser(req, req.params.id, (current, transaction) => current.update({ isActive: true }, { transaction }));
  res.json({ message: 'User activated successfully', user });
}));

// DELETE /api/users/:id - admins. Erases the account; deactivating it instead
// keeps the person's name on the work they did.
router.delete('/:id', requireAdmin, [validId], handle('delete user', async (req, res) => {
  if (req.user.id === req.params.id) throw new HttpError(400, 'You cannot delete your own account');
  await changeUser(req, req.params.id, (current, transaction) => current.destroy({ transaction }));
  res.json({ message: 'User deleted successfully' });
}));

module.exports = router;
