'use strict';

const { validationResult } = require('express-validator');
const { Op } = require('sequelize');

/** Thrown by a route to answer with a specific status and message. */
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/**
 * Wraps a route so it can be written as a plain async function:
 *  - validation errors collected by express-validator answer 400,
 *  - a thrown HttpError answers with its status,
 *  - a database uniqueness or foreign-key failure answers 409,
 *  - anything else answers 500 without leaking details in production.
 */
const handle = (label, fn) => async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ error: 'Validation failed', details: errors.array() });
  }
  try {
    await fn(req, res);
  } catch (error) {
    if (error instanceof HttpError) {
      return res.status(error.status).json({ error: error.message });
    }
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({ error: 'That conflicts with an existing record' });
    }
    if (error.name === 'SequelizeForeignKeyConstraintError') {
      return res.status(409).json({ error: 'Another record still refers to this one' });
    }
    console.error(`${label} error:`, error);
    res.status(500).json({
      error: `Failed to ${label}`,
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

const paging = (query, defaultLimit = 20) => {
  const page = parseInt(query.page, 10) || 1;
  const limit = parseInt(query.limit, 10) || defaultLimit;
  return { page, limit, offset: (page - 1) * limit };
};

const pagination = ({ page, limit }, count) => ({
  currentPage: page,
  totalPages: Math.ceil(count / limit),
  totalCount: count,
  limit
});

/** A condition that matches text containing `term`, ignoring capitals. % and _ are ordinary characters. */
const contains = (term) => ({ [Op.iLike]: `%${String(term).replace(/[\\%_]/g, '\\$&')}%` });

/** "1 open deal", "3 open deals", "2 properties". */
const countOf = (count, noun) => `${count} ${count === 1 ? noun : `${noun}s`.replace(/ys$/, 'ies')}`;

/** ["a", "b", "c"] as "a, b and c". */
const listOf = (items) => items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;

/**
 * Refuses (409) to remove a record while work is still attached to it.
 * `counts` maps a noun to how many there are, e.g. { 'open deal': 2 }.
 */
const mustBeFree = (what, counts, advice) => {
  const attached = Object.entries(counts).filter(([, count]) => count > 0).map(([noun, count]) => countOf(count, noun));
  if (attached.length === 0) return;
  const total = sum(Object.values(counts));
  throw new HttpError(409, `${what} ${listOf(attached)}. ${total === 1 ? advice.replace('them', 'it') : advice}`);
};

/** Sums money values that arrive from the database as strings. */
const sum = (values) => Math.round(values.reduce((total, value) => total + (parseFloat(value) || 0), 0) * 100) / 100;

module.exports = { HttpError, handle, paging, pagination, contains, mustBeFree, sum };
