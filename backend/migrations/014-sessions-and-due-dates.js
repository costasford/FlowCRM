'use strict';

/**
 * users.sessionVersion  goes up when a password changes or an account is
 *                       deactivated. A session token carries the number it was
 *                       issued with, so older tokens stop working at once.
 * tasks.dueDate         becomes a plain calendar date. As a timestamp it was
 *                       stored as midnight UTC, which is the evening before in
 *                       the Americas, so tasks showed as due a day early.
 */
module.exports = {
  async up(queryInterface) {
    const { sequelize } = queryInterface;
    await sequelize.transaction(async (transaction) => {
      const run = (sql) => sequelize.query(sql, { transaction });
      await run('ALTER TABLE "users" ADD COLUMN "sessionVersion" INTEGER NOT NULL DEFAULT 0;');
      await run(`ALTER TABLE "tasks" ALTER COLUMN "dueDate" TYPE DATE USING ("dueDate" AT TIME ZONE 'UTC')::date;`);
    });
  },

  async down(queryInterface) {
    const { sequelize } = queryInterface;
    await sequelize.transaction(async (transaction) => {
      const run = (sql) => sequelize.query(sql, { transaction });
      await run(`ALTER TABLE "tasks" ALTER COLUMN "dueDate" TYPE TIMESTAMPTZ USING ("dueDate"::timestamp AT TIME ZONE 'UTC');`);
      await run('ALTER TABLE "users" DROP COLUMN "sessionVersion";');
    });
  }
};
