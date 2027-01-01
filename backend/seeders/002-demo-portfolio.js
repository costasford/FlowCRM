'use strict';

const { loadDemoData } = require('../scripts/demoData');

/**
 * Demo data only: a small sample portfolio for the public demo login.
 * Skipped if the database already holds properties, so running the seed
 * twice never duplicates anything. To replace the sample data with a fresh
 * copy, use `npm run reset-demo`.
 */
module.exports = {
  up: async () => {
    const db = require('../models');
    if (await db.Property.count()) {
      console.log('Properties already exist; sample data not added.');
      return;
    }
    const demoUser = await db.User.findOne({ where: { isActive: true }, order: [['createdAt', 'ASC']] });
    if (!demoUser) throw new Error('No user to give the sample tasks to. Run the user seed first.');

    const counts = await db.sequelize.transaction((transaction) => loadDemoData(db, { userId: demoUser.id, transaction }));
    console.log('Sample portfolio added:', counts);
  },

  down: async () => {
    throw new Error('Use `npm run reset-demo` to replace the sample data.');
  }
};
