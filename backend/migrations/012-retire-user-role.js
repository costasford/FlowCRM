'use strict';

/**
 * 'user' and 'agent' were two names for the same lowest level of access, and
 * the frontend only ever knew 'agent'. Move everyone to 'agent' and make it
 * the default. The 'user' value stays in the enum: PostgreSQL cannot drop an
 * enum value without rebuilding the type, and leaving it unused is harmless.
 */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`UPDATE "users" SET "role" = 'agent' WHERE "role" = 'user';`);
    await queryInterface.sequelize.query(`ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'agent';`);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'user';`);
  }
};
