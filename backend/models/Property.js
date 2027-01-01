'use strict';
const { Model } = require('sequelize');

const PROPERTY_TYPES = ['residential', 'commercial', 'mixed'];

module.exports = (sequelize, DataTypes) => {
  class Property extends Model {
    static associate(models) {
      Property.hasMany(models.Unit, { foreignKey: 'propertyId', as: 'units' });
      Property.hasMany(models.Deal, { foreignKey: 'propertyId', as: 'deals' });
      Property.hasMany(models.MaintenanceRequest, { foreignKey: 'propertyId', as: 'maintenanceRequests' });
      Property.belongsTo(models.Contact, { foreignKey: 'ownerContactId', as: 'owner' });
    }
  }

  Property.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    name: { type: DataTypes.STRING, allowNull: false, validate: { notEmpty: true, len: [1, 255] } },
    type: { type: DataTypes.ENUM(...PROPERTY_TYPES), allowNull: false, defaultValue: 'residential' },
    addressLine1: { type: DataTypes.STRING, allowNull: true },
    addressLine2: { type: DataTypes.STRING, allowNull: true },
    city: { type: DataTypes.STRING(100), allowNull: true },
    state: { type: DataTypes.STRING(100), allowNull: true },
    postalCode: { type: DataTypes.STRING(20), allowNull: true },
    ownerContactId: { type: DataTypes.UUID, allowNull: true },
    notes: { type: DataTypes.TEXT, allowNull: true },
    isActive: { type: DataTypes.BOOLEAN, defaultValue: true }
  }, {
    sequelize,
    modelName: 'Property',
    tableName: 'properties',
    timestamps: true
  });

  Property.TYPES = PROPERTY_TYPES;
  return Property;
};
