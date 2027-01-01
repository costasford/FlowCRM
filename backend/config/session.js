'use strict';

const jwt = require('jsonwebtoken');

/** A signed token that lets `user` in until it expires or their sessions are ended. */
const createToken = (user) => jwt.sign(
  { userId: user.id, email: user.email, role: user.role, sessionVersion: user.sessionVersion },
  process.env.JWT_SECRET,
  { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
);

/** False for a token issued before the user's password changed. Tokens from before this check count as version 0. */
const isCurrentSession = (decoded, user) => (decoded.sessionVersion || 0) === user.sessionVersion;

/** The change to save on a user to sign them out everywhere. */
const endSessions = (user) => ({ sessionVersion: user.sessionVersion + 1 });

module.exports = { createToken, isCurrentSession, endSessions };
