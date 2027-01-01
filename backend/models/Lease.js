'use strict';
const { Model } = require('sequelize');

const LEASE_STATUSES = ['draft', 'active', 'ended'];

module.exports = (sequelize, DataTypes) => {
  class Lease extends Model {
    static associate(models) {
      Lease.belongsTo(models.Unit, { foreignKey: 'unitId', as: 'unit' });
      Lease.belongsTo(models.Contact, { foreignKey: 'tenantContactId', as: 'tenant' });
    }
  }

  Lease.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    unitId: { type: DataTypes.UUID, allowNull: false },
    tenantContactId: { type: DataTypes.UUID, allowNull: false },
    startDate: { type: DataTypes.DATEONLY, allowNull: false },
    // Null means month-to-month.
    endDate: { type: DataTypes.DATEONLY, allowNull: true },
    // Per month.
    rentAmount: { type: DataTypes.DECIMAL(12, 2), allowNull: false, validate: { min: 0 } },
    depositAmount: { type: DataTypes.DECIMAL(12, 2), allowNull: true, validate: { min: 0 } },
    status: { type: DataTypes.ENUM(...LEASE_STATUSES), allowNull: false, defaultValue: 'active' },
    notes: { type: DataTypes.TEXT, allowNull: true }
  }, {
    sequelize,
    modelName: 'Lease',
    tableName: 'leases',
    timestamps: true
  });

  Lease.STATUSES = LEASE_STATUSES;
  return Lease;
};
