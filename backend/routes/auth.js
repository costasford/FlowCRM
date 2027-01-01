const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { body, validationResult } = require('express-validator');
const { Op } = require('sequelize');
const { User, sequelize } = require('../models');
const { DEFAULT_ROLE } = require('../config/permissions');
const { PASSWORD_SALT_ROUNDS, passwordRule, emailRule } = require('../config/account');
const { createToken, endSessions } = require('../config/session');
const { authenticateToken } = require('../middleware/auth');
const router = express.Router();

// Reset tokens are stored hashed, like passwords: someone who can read the
// database (or a backup of it) must not be able to use one.
const hashResetToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

// Only local development and the test suite get the raw token back in the
// response. Anywhere else it must travel by email, which is not built yet.
const exposeResetToken = () => ['development', 'test'].includes(process.env.NODE_ENV);

// Validation rules
const registerValidation = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Name is required')
    .isLength({ min: 1, max: 255 })
    .withMessage('Name must be between 1 and 255 characters'),
  emailRule(body('email')),
  passwordRule(body('password'))
];

const loginValidation = [
  emailRule(body('email')),
  body('password')
    .notEmpty()
    .withMessage('Password is required')
];

// POST /api/auth/register - Register new user
router.post('/register', registerValidation, async (req, res) => {
  try {
    // Check for validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }

    // A role in the request is ignored on purpose: people who sign up
    // themselves always start with the lowest level of access. Only an admin
    // can raise it, through /api/users.
    const { name, email, password } = req.body;
    const role = DEFAULT_ROLE;

    // Check if user already exists
    const existingUser = await User.findOne({ where: { email } });
    if (existingUser) {
      return res.status(409).json({
        error: 'User with this email already exists'
      });
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, PASSWORD_SALT_ROUNDS);

    // Create user
    const user = await User.create({
      name,
      email,
      passwordHash,
      role
    });

    // Generate token
    const token = createToken(user);

    // Update last login
    await user.update({ lastLoginAt: new Date() });

    res.status(201).json({
      message: 'User registered successfully',
      token, // Return token in response body for localStorage
      user: user.toJSON()
    });

  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({
      error: 'Failed to register user',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// POST /api/auth/login - Login user
router.post('/login', loginValidation, async (req, res) => {
  try {
    // Check for validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }

    const { email, password } = req.body;

    // Find user
    const user = await User.scope('withSecrets').findOne({ where: { email } });
    if (!user || !user.isActive) {
      return res.status(401).json({
        error: 'Invalid email or password'
      });
    }

    // Check password
    const isValidPassword = await bcrypt.compare(password, user.passwordHash);
    if (!isValidPassword) {
      return res.status(401).json({
        error: 'Invalid email or password'
      });
    }

    // Generate token
    const token = createToken(user);

    // Update last login
    await user.update({ lastLoginAt: new Date() });

    res.json({
      message: 'Login successful',
      token, // Return token in response body for localStorage
      user: user.toJSON()
    });

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      error: 'Failed to login',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// GET /api/auth/me - Get current user profile
router.get('/me', authenticateToken, (req, res) => {
  res.json({ user: req.user });
});

// POST /api/auth/logout - Logout user (localStorage handles token removal)
router.post('/logout', (req, res) => {
  // With localStorage tokens, logout is handled client-side
  // This endpoint can be used for server-side cleanup if needed
  res.json({
    message: 'Logged out successfully'
  });
});

// POST /api/auth/forgot-password - Request password reset
router.post('/forgot-password', [
  emailRule(body('email'))
], async (req, res) => {
  try {
    // Check for validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }

    const { email } = req.body;

    // Find user
    const user = await User.findOne({ where: { email, isActive: true } });
    
    // Always return success for security (don't reveal if user exists)
    if (!user) {
      return res.json({
        message: 'If an account with this email exists, you will receive password reset instructions.'
      });
    }

    // Generate reset token
    const resetToken = crypto.randomBytes(32).toString('hex');
    const tokenExpires = new Date(Date.now() + 1000 * 60 * 60); // 1 hour from now

    // Save only the hash of the token
    await user.update({
      passwordResetToken: hashResetToken(resetToken),
      passwordResetTokenExpires: tokenExpires
    });

    // Sending the email is not built yet, so outside development nothing
    // carries the token to the user. It is never written to the logs.
    res.json({
      message: 'If an account with this email exists, you will receive password reset instructions.',
      ...(exposeResetToken() && { resetToken })
    });

  } catch (error) {
    console.error('Forgot password error:', error);
    res.status(500).json({
      error: 'Failed to process password reset request',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// POST /api/auth/reset-password - Reset password with token
router.post('/reset-password', [
  body('token')
    .notEmpty()
    .withMessage('Reset token is required'),
  passwordRule(body('password'))
], async (req, res) => {
  try {
    // Check for validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }

    const { token, password } = req.body;

    const findByToken = (options) => User.findOne({
      where: {
        passwordResetToken: hashResetToken(String(token)),
        passwordResetTokenExpires: { [Op.gt]: new Date() },
        isActive: true
      },
      ...options
    });
    const refuse = () => res.status(400).json({ error: 'Invalid or expired reset token' });

    if (!(await findByToken())) return refuse();
    const passwordHash = await bcrypt.hash(password, PASSWORD_SALT_ROUNDS);

    // Look again while holding the row, so a token works once and a change made
    // during the hashing is not lost. Then set the password, clear the token,
    // and sign out every open session.
    const changed = await sequelize.transaction(async (transaction) => {
      const user = await findByToken({ transaction, lock: true });
      return user && user.update({
        passwordHash,
        ...endSessions(user),
        passwordResetToken: null,
        passwordResetTokenExpires: null
      }, { transaction });
    });
    if (!changed) return refuse();

    res.json({
      message: 'Password reset successfully'
    });

  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({
      error: 'Failed to reset password',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

module.exports = router;