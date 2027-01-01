'use strict';

const bcrypt = require('bcryptjs');
const { randomUUID } = require('crypto');

/**
 * Demo data only. `npm run seed` fills an empty database with sample records
 * and one public demo login, so the "Try Demo Account" button works.
 *
 * It deliberately creates no admin: a password written in a public repository
 * is not a password. On a real deployment, skip the seed and create your own
 * admin with `npm run create-admin`.
 */
const DEMO_EMAIL = 'agent@flowcrm.com';
const DEMO_PASSWORD = 'user123'; // public by design: it is printed on the login page

module.exports = {
  up: async (queryInterface) => {
    // Safe to run again: an existing demo login is left as it is.
    const [existing] = await queryInterface.sequelize.query(
      'SELECT 1 FROM users WHERE email = :email', { replacements: { email: DEMO_EMAIL } }
    );
    if (existing.length > 0) {
      console.log(`Demo login ${DEMO_EMAIL} already exists; left as it is.`);
      return;
    }

    await queryInterface.bulkInsert('users', [{
      id: randomUUID(),
      name: 'Leasing Agent',
      email: DEMO_EMAIL,
      passwordHash: await bcrypt.hash(DEMO_PASSWORD, 12),
      role: 'agent',
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date()
    }], {});

    console.log(`Demo login created: ${DEMO_EMAIL} (agent role).`);
    console.log('No admin was created. Run `npm run create-admin` to make one.');
  },

  down: async (queryInterface) => {
    await queryInterface.bulkDelete('users', { email: DEMO_EMAIL }, {});
  }
};
