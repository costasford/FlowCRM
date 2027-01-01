'use strict';

const MIN_PASSWORD_LENGTH = 8;
const PASSWORD_SALT_ROUNDS = 12;

/** Adds the rules every new password must meet to an express-validator chain. */
const passwordRule = (chain) => chain
  .isString().withMessage('Password is required').bail()
  .isLength({ min: MIN_PASSWORD_LENGTH })
  .withMessage(`Password must be at least ${MIN_PASSWORD_LENGTH} characters long`)
  .custom((password) => password.trim() !== '').withMessage('Password cannot be only spaces');

/**
 * Checks an email address and evens out its capitals, and nothing else.
 * express-validator's normalizeEmail goes further (it drops the dots and +tags
 * from Gmail addresses), which would store something the person never typed.
 */
const emailRule = (chain) => chain
  .isEmail().withMessage('Please provide a valid email')
  .toLowerCase();

module.exports = { PASSWORD_SALT_ROUNDS, passwordRule, emailRule };
