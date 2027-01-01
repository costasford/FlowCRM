'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class Unit extends Model {
    static associate(models) {
      Unit.belongsTo(models.Property, { foreignKey: 'propertyId', as: 'property' });
      Unit.hasMany(models.Lease, { foreignKey: 'unitId', as: 'leases' });
      Unit.hasMany(models.MaintenanceRequest, { foreignKey: 'unitId', as: 'maintenanceRequests' });
    }
  }

  Unit.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    propertyId: { type: DataTypes.UUID, allowNull: false },
    // What people call it: "4B", "Suite 200", "Warehouse 3".
    label: { type: DataTypes.STRING(50), allowNull: false, validate: { notEmpty: true } },
    bedrooms: { type: DataTypes.INTEGER, allowNull: true, validate: { min: 0 } },
    bathrooms: { type: DataTypes.DECIMAL(3, 1), allowNull: true, validate: { min: 0 } },
    squareFeet: { type: DataTypes.INTEGER, allowNull: true, validate: { min: 0 } },
    // The asking rent per month; what a lease actually charges is on the lease.
    marketRent: { type: DataTypes.DECIMAL(12, 2), allowNull: true, validate: { min: 0 } },
    notes: { type: DataTypes.TEXT, allowNull: true },
    isActive: { type: DataTypes.BOOLEAN, defaultValue: true }
  }, {
    sequelize,
    modelName: 'Unit',
    tableName: 'units',
    timestamps: true
  });

  return Unit;
};
