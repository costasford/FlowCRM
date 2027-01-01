'use strict';

// Runs once before the whole suite: empty the test database, then build the
// schema with the real migrations, the same way production does. A schema
// built from the models instead would hide any migration that is wrong.
const { execSync } = require('child_process');
const path = require('path');

module.exports = async () => {
  require('./env');
  const { Sequelize } = require('sequelize');
  const config = require('../config/config.js').test;

  const sequelize = new Sequelize(config.database, config.username, config.password, config);
  try {
    await sequelize.authenticate();
  } catch (error) {
    throw new Error(
      `Cannot reach the test database at ${config.host}:${config.port} (${error.message}).\n` +
      'Start one with `npm run test:db`, or point DB_HOST/DB_PORT/DB_USER/DB_PASSWORD/DB_NAME_TEST at your own.'
    );
  }
  await sequelize.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await sequelize.close();

  execSync('npx sequelize-cli db:migrate --env test', {
    cwd: path.resolve(__dirname, '..'),
    env: process.env,
    stdio: 'pipe'
  });
};
