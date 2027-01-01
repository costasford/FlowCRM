'use strict';
const { Model } = require('sequelize');

const PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const STATUSES = ['open', 'in_progress', 'completed', 'cancelled'];

module.exports = (sequelize, DataTypes) => {
  class MaintenanceRequest extends Model {
    static associate(models) {
      MaintenanceRequest.belongsTo(models.Property, { foreignKey: 'propertyId', as: 'property' });
      MaintenanceRequest.belongsTo(models.Unit, { foreignKey: 'unitId', as: 'unit' });
      MaintenanceRequest.belongsTo(models.Contact, { foreignKey: 'requestedByContactId', as: 'requestedBy' });
      MaintenanceRequest.belongsTo(models.Contact, { foreignKey: 'vendorContactId', as: 'vendor' });
      MaintenanceRequest.belongsTo(models.User, { foreignKey: 'assignedUserId', as: 'assignedUser' });
    }
  }

  MaintenanceRequest.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    propertyId: { type: DataTypes.UUID, allowNull: false },
    unitId: { type: DataTypes.UUID, allowNull: true },
    title: { type: DataTypes.STRING, allowNull: false, validate: { notEmpty: true, len: [1, 255] } },
    description: { type: DataTypes.TEXT, allowNull: true },
    priority: { type: DataTypes.ENUM(...PRIORITIES), allowNull: false, defaultValue: 'medium' },
    status: { type: DataTypes.ENUM(...STATUSES), allowNull: false, defaultValue: 'open' },
    requestedByContactId: { type: DataTypes.UUID, allowNull: true },
    vendorContactId: { type: DataTypes.UUID, allowNull: true },
    assignedUserId: { type: DataTypes.UUID, allowNull: true },
    cost: { type: DataTypes.DECIMAL(12, 2), allowNull: true, validate: { min: 0 } },
    completedAt: { type: DataTypes.DATE, allowNull: true }
  }, {
    sequelize,
    modelName: 'MaintenanceRequest',
    tableName: 'maintenance_requests',
    timestamps: true
  });

  MaintenanceRequest.PRIORITIES = PRIORITIES;
  MaintenanceRequest.STATUSES = STATUSES;
  return MaintenanceRequest;
};
