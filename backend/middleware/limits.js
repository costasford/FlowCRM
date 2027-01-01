'use strict';

const rateLimit = require('express-rate-limit');

const WINDOW = { windowMs: 15 * 60 * 1000, standardHeaders: true, legacyHeaders: false };

// Counted per address, and a whole office can share one. A dashboard load is 5+
// requests and searching sends one per pause in typing, so this only stops
// runaway scripts.
const apiLimit = rateLimit({
  ...WINDOW,
  max: () => parseInt(process.env.API_RATE_LIMIT_MAX, 10) || 2000,
  message: { error: 'Too many requests. Please wait a few minutes and try again.' }
});

// Anywhere a password can be tried gets a much tighter limit, so passwords
// cannot be guessed at speed. AUTH_RATE_LIMIT_MAX exists so the test suite can
// turn the limit down and prove it works.
const passwordLimit = {
  ...WINDOW,
  max: () => parseInt(process.env.AUTH_RATE_LIMIT_MAX, 10) || 20,
  message: { error: 'Too many attempts. Please wait a few minutes and try again.' }
};

/** For signing in, signing up and resetting a password. Counted per address. */
const signInLimit = rateLimit(passwordLimit);

/** For changes that need your current password. Counts only failures, per account. */
const currentPasswordLimit = rateLimit({
  ...passwordLimit,
  skip: (req) => !req.body?.currentPassword,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => req.user.id
});

module.exports = { apiLimit, signInLimit, currentPasswordLimit };
