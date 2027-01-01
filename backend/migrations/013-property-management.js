'use strict';

/**
 * Turns the generic CRM schema into a property-management one.
 *
 *   companies  ->  properties   (same rows and ids; gains a type and an address)
 *   new:           units, leases, maintenance_requests
 *   contacts       gain a type (prospect, tenant, owner, vendor) and a
 *                  free-text company name instead of a link to a "company"
 *   deals          are the leasing pipeline: stages renamed, optional unit
 *
 * Everything runs in one transaction, so a failure leaves the old schema intact.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const { sequelize } = queryInterface;
    const uuid = { type: Sequelize.UUID, defaultValue: Sequelize.UUIDV4, primaryKey: true, allowNull: false };
    const timestamps = {
      createdAt: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
      updatedAt: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW }
    };
    const money = { type: Sequelize.DECIMAL(12, 2), allowNull: true };

    await sequelize.transaction(async (transaction) => {
      const run = (sql) => sequelize.query(sql, { transaction });

      // --- properties -------------------------------------------------------
      await run('ALTER TABLE "companies" RENAME TO "properties";');
      await run(`CREATE TYPE "enum_properties_type" AS ENUM ('residential', 'commercial', 'mixed');`);
      await run(`
        ALTER TABLE "properties"
          ADD COLUMN "type" "enum_properties_type" NOT NULL DEFAULT 'residential',
          ADD COLUMN "addressLine1" VARCHAR(255),
          ADD COLUMN "addressLine2" VARCHAR(255),
          ADD COLUMN "city" VARCHAR(100),
          ADD COLUMN "state" VARCHAR(100),
          ADD COLUMN "postalCode" VARCHAR(20),
          ADD COLUMN "ownerContactId" UUID REFERENCES "contacts" ("id") ON DELETE SET NULL;
      `);
      // The old "industry" text said what kind of property it was.
      await run(`
        UPDATE "properties" SET "type" = 'commercial'
        WHERE "industry" IS NOT NULL AND "industry" NOT ILIKE '%residential%';
      `);
      // The old "location" was free text, usually "City, ST".
      await run(`
        UPDATE "properties" SET
          "city" = NULLIF(TRIM(SPLIT_PART("location", ',', 1)), ''),
          "state" = NULLIF(TRIM(SPLIT_PART("location", ',', 2)), '')
        WHERE "location" IS NOT NULL;
      `);

      // --- contacts ---------------------------------------------------------
      await run(`CREATE TYPE "enum_contacts_type" AS ENUM ('prospect', 'tenant', 'owner', 'vendor', 'other');`);
      await run(`
        ALTER TABLE "contacts"
          ADD COLUMN "type" "enum_contacts_type" NOT NULL DEFAULT 'prospect',
          ADD COLUMN "companyName" VARCHAR(255);
      `);
      // A contact's "company" used to be one of the rows that are now
      // properties. Keep the name as text so nothing is lost.
      await run(`
        UPDATE "contacts" SET "companyName" = p."name"
        FROM "properties" p WHERE "contacts"."companyId" = p."id";
      `);
      await run('ALTER TABLE "contacts" DROP COLUMN "companyId";');

      await run(`
        ALTER TABLE "properties"
          DROP COLUMN IF EXISTS "industry",
          DROP COLUMN IF EXISTS "size",
          DROP COLUMN IF EXISTS "website",
          DROP COLUMN IF EXISTS "revenue",
          DROP COLUMN IF EXISTS "phone",
          DROP COLUMN IF EXISTS "location";
      `);
      await run('DROP TYPE IF EXISTS "enum_companies_size";');
      await run('CREATE INDEX "properties_type" ON "properties" ("type");');
      await run('CREATE INDEX "contacts_type" ON "contacts" ("type");');

      // --- units ------------------------------------------------------------
      await queryInterface.createTable('units', {
        id: uuid,
        propertyId: {
          type: Sequelize.UUID,
          allowNull: false,
          references: { model: 'properties', key: 'id' },
          onDelete: 'CASCADE'
        },
        label: { type: Sequelize.STRING(50), allowNull: false },
        bedrooms: { type: Sequelize.INTEGER, allowNull: true },
        bathrooms: { type: Sequelize.DECIMAL(3, 1), allowNull: true },
        squareFeet: { type: Sequelize.INTEGER, allowNull: true },
        marketRent: money,
        notes: { type: Sequelize.TEXT, allowNull: true },
        isActive: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
        ...timestamps
      }, { transaction });
      // "Unit 4B" can exist once per property (among units not removed).
      await run(`
        CREATE UNIQUE INDEX "units_property_label" ON "units" ("propertyId", LOWER("label"))
        WHERE "isActive";
      `);

      // --- leases -----------------------------------------------------------
      await queryInterface.createTable('leases', {
        id: uuid,
        unitId: {
          type: Sequelize.UUID,
          allowNull: false,
          references: { model: 'units', key: 'id' },
          onDelete: 'RESTRICT'
        },
        tenantContactId: {
          type: Sequelize.UUID,
          allowNull: false,
          references: { model: 'contacts', key: 'id' },
          onDelete: 'RESTRICT'
        },
        startDate: { type: Sequelize.DATEONLY, allowNull: false },
        // No end date means month-to-month.
        endDate: { type: Sequelize.DATEONLY, allowNull: true },
        rentAmount: { ...money, allowNull: false },
        depositAmount: money,
        status: {
          type: Sequelize.ENUM('draft', 'active', 'ended'),
          allowNull: false,
          defaultValue: 'active'
        },
        notes: { type: Sequelize.TEXT, allowNull: true },
        ...timestamps
      }, { transaction });
      // The rule that makes occupancy trustworthy: a unit has at most one
      // active lease. Enforced by the database, not only by the API.
      await run(`
        CREATE UNIQUE INDEX "leases_one_active_per_unit" ON "leases" ("unitId")
        WHERE "status" = 'active';
      `);
      await run('CREATE INDEX "leases_tenant" ON "leases" ("tenantContactId");');
      await run('CREATE INDEX "leases_end_date" ON "leases" ("endDate");');
      await run('ALTER TABLE "leases" ADD CONSTRAINT "leases_dates" CHECK ("endDate" IS NULL OR "endDate" >= "startDate");');

      // --- maintenance requests --------------------------------------------
      await queryInterface.createTable('maintenance_requests', {
        id: uuid,
        propertyId: {
          type: Sequelize.UUID,
          allowNull: false,
          references: { model: 'properties', key: 'id' },
          onDelete: 'CASCADE'
        },
        unitId: {
          type: Sequelize.UUID,
          allowNull: true,
          references: { model: 'units', key: 'id' },
          onDelete: 'SET NULL'
        },
        title: { type: Sequelize.STRING(255), allowNull: false },
        description: { type: Sequelize.TEXT, allowNull: true },
        priority: {
          type: Sequelize.ENUM('low', 'medium', 'high', 'urgent'),
          allowNull: false,
          defaultValue: 'medium'
        },
        status: {
          type: Sequelize.ENUM('open', 'in_progress', 'completed', 'cancelled'),
          allowNull: false,
          defaultValue: 'open'
        },
        requestedByContactId: {
          type: Sequelize.UUID,
          allowNull: true,
          references: { model: 'contacts', key: 'id' },
          onDelete: 'SET NULL'
        },
        vendorContactId: {
          type: Sequelize.UUID,
          allowNull: true,
          references: { model: 'contacts', key: 'id' },
          onDelete: 'SET NULL'
        },
        assignedUserId: {
          type: Sequelize.UUID,
          allowNull: true,
          references: { model: 'users', key: 'id' },
          onDelete: 'SET NULL'
        },
        cost: money,
        completedAt: { type: Sequelize.DATE, allowNull: true },
        ...timestamps
      }, { transaction });
      await run('CREATE INDEX "maintenance_property" ON "maintenance_requests" ("propertyId");');
      await run('CREATE INDEX "maintenance_status" ON "maintenance_requests" ("status");');

      // --- deals: the leasing pipeline ---------------------------------------
      await run('ALTER TABLE "deals" RENAME COLUMN "companyId" TO "propertyId";');
      await run('ALTER TABLE "deals" ADD COLUMN "unitId" UUID REFERENCES "units" ("id") ON DELETE SET NULL;');
      const stages = {
        lead: 'inquiry',
        qualified: 'showing',
        proposal: 'application',
        negotiation: 'approval',
        closed_won: 'leased',
        closed_lost: 'lost'
      };
      for (const [from, to] of Object.entries(stages)) {
        await run(`ALTER TYPE "enum_deals_stage" RENAME VALUE '${from}' TO '${to}';`);
      }
    });
  },

  async down() {
    throw new Error(
      'Migration 013 is not reversible: it drops columns (industry, size, website, revenue, location). ' +
      'Restore from a backup taken before it ran.'
    );
  }
};
