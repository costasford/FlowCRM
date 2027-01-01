'use strict';

/**
 * Replace every property, unit, lease, contact, deal, task, activity and
 * maintenance request with a fresh copy of the sample portfolio.
 *
 *   npm run reset-demo -- --yes
 *
 * For a public demo only. It deletes all records in those tables (not users)
 * and refuses to run without --yes.
 */
require('dotenv').config();
const db = require('../models');
const { loadDemoData, DEMO_TABLES } = require('./demoData');

async function main() {
  if (!process.argv.includes('--yes')) {
    console.error('This deletes every property, lease, contact, deal, task and activity, then loads the sample portfolio.');
    console.error('Run it again with --yes if that is what you want:  npm run reset-demo -- --yes');
    process.exitCode = 1;
    return;
  }

  const email = process.env.DEMO_ACCOUNT_EMAIL;
  const demoUser =
    (email && (await db.User.findOne({ where: { email, isActive: true } }))) ||
    (await db.User.findOne({ where: { isActive: true }, order: [['createdAt', 'ASC']] }));
  if (!demoUser) throw new Error('No active user to give the sample tasks to.');

  const counts = await db.sequelize.transaction(async (transaction) => {
    await db.sequelize.query(`TRUNCATE ${DEMO_TABLES.map((table) => `"${table}"`).join(', ')} CASCADE;`, { transaction });
    return loadDemoData(db, { userId: demoUser.id, transaction });
  });
  console.log(`Sample portfolio loaded (tasks assigned to ${demoUser.email}):`, counts);
}

main()
  .catch((error) => {
    console.error('Reset failed; nothing was changed.', error.message);
    process.exitCode = 1;
  })
  .finally(() => db.sequelize.close());
