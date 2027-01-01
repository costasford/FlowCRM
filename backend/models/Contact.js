'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class Contact extends Model {
    static associate(models) {
      Contact.hasMany(models.Lease, {
        foreignKey: 'tenantContactId',
        as: 'leases'
      });
      Contact.hasMany(models.Deal, {
        foreignKey: 'contactId',
        as: 'deals'
      });
      Contact.hasMany(models.Activity, {
        foreignKey: 'contactId',
        as: 'activities'
      });
      Contact.hasMany(models.Task, {
        foreignKey: 'contactId',
        as: 'tasks'
      });
      Contact.hasOne(models.LeadScore, {
        foreignKey: 'contactId',
        as: 'leadScore'
      });
    }
  }

  Contact.init({
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true
    },
    name: {
      type: DataTypes.STRING,
      allowNull: false,
      validate: {
        notEmpty: true,
        len: [1, 255]
      }
    },
    email: {
      type: DataTypes.STRING,
      allowNull: true,
      validate: {
        isEmail: true
      }
    },
    phone: {
      type: DataTypes.STRING,
      allowNull: true,
      validate: {
        len: [0, 20]
      }
    },
    // What this person is to the business. A prospect becomes a tenant when
    // a lease for them becomes active.
    type: {
      type: DataTypes.ENUM('prospect', 'tenant', 'owner', 'vendor', 'other'),
      allowNull: false,
      defaultValue: 'prospect'
    },
    // Where they work, as plain text (a vendor's firm, an owner's LLC).
    companyName: {
      type: DataTypes.STRING,
      allowNull: true,
      validate: {
        len: [0, 255]
      }
    },
    tags: {
      type: DataTypes.ARRAY(DataTypes.STRING),
      defaultValue: [],
      allowNull: false
    },
    source: {
      type: DataTypes.ENUM('website', 'referral', 'social_media', 'cold_outreach', 'event', 'advertisement', 'other'),
      allowNull: true,
      defaultValue: 'other'
    },
    lastContacted: {
      type: DataTypes.DATE,
      allowNull: true
    },
    position: {
      type: DataTypes.STRING,
      allowNull: true,
      validate: {
        len: [0, 100]
      }
    },
    notes: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      defaultValue: true
    }
  }, {
    sequelize,
    modelName: 'Contact',
    tableName: 'contacts',
    timestamps: true,
    indexes: [
      {
        fields: ['email']
      },
      {
        fields: ['type']
      },
      {
        fields: ['source']
      },
      {
        fields: ['tags']
      }
    ]
  });

  return Contact;
};