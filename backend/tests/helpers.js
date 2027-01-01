'use strict';

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const request = require('supertest');

const app = require('../app');
const db = require('../models');

const PASSWORD = 'correct-horse-battery';

/** Empty every table, so each test file starts from nothing. */
async function resetDatabase() {
  const tables = Object.values(db.sequelize.models).map((model) => `"${model.getTableName()}"`);
  await db.sequelize.query(`TRUNCATE ${tables.join(', ')} RESTART IDENTITY CASCADE;`);
}

let counter = 0;

/** Insert a user directly and return it with a signed token for the API. */
async function createUser(overrides = {}) {
  counter += 1;
  const user = await db.User.create({
    name: `Test ${overrides.role || 'agent'} ${counter}`,
    email: `user${counter}@example.test`,
    passwordHash: await bcrypt.hash(overrides.password || PASSWORD, 4),
    role: 'agent',
    ...overrides,
    password: undefined
  });
  const token = jwt.sign({ userId: user.id, email: user.email, role: user.role }, process.env.JWT_SECRET, { expiresIn: '1h' });
  return { user, token, auth: { Authorization: `Bearer ${token}` } };
}

/** One user per role, for permission tests. */
async function createTeam() {
  return {
    admin: await createUser({ role: 'admin' }),
    manager: await createUser({ role: 'manager' }),
    agent: await createUser({ role: 'agent' })
  };
}

/** Fails if any secret field appears anywhere in a response body. */
function expectNoSecrets(body) {
  const text = JSON.stringify(body);
  expect(text).not.toMatch(/passwordHash/);
  expect(text).not.toMatch(/passwordResetToken/);
}

const api = () => request(app);
const closeDatabase = () => db.sequelize.close();

module.exports = { api, db, PASSWORD, resetDatabase, createUser, createTeam, expectNoSecrets, closeDatabase };
