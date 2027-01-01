'use strict';
const { Model } = require('sequelize');

// Never sent to a client. They are left out of every query by default (see
// defaultScope below), so a user loaded as part of another record, such as a
// task's assignee, cannot carry them either. Code that really needs them
// (checking a password, resetting one) asks with User.scope('withSecrets').
const SECRET_FIELDS = ['passwordHash', 'passwordResetToken', 'passwordResetTokenExpires'];

module.exports = (sequelize, DataTypes) => {
  class User extends Model {
    static associate(models) {
      User.hasMany(models.Task, {
        foreignKey: 'assignedUserId',
        as: 'assignedTasks'
      });
    }

    // Instance method to get user without sensitive data
    toJSON() {
      const values = { ...this.get() };
      SECRET_FIELDS.forEach((field) => delete values[field]);
      return values;
    }
  }

  User.init({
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
      allowNull: false,
      unique: true,
      validate: {
        isEmail: true,
        notEmpty: true
      }
    },
    passwordHash: {
      type: DataTypes.STRING,
      allowNull: false
    },
    role: {
      type: DataTypes.ENUM('admin', 'manager', 'agent', 'user'),
      defaultValue: 'agent',
      allowNull: false
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      defaultValue: true
    },
    // See config/session.js: a token from an earlier version no longer works.
    sessionVersion: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0
    },
    lastLoginAt: {
      type: DataTypes.DATE,
      allowNull: true
    },
    passwordResetToken: {
      type: DataTypes.STRING,
      allowNull: true
    },
    passwordResetTokenExpires: {
      type: DataTypes.DATE,
      allowNull: true
    }
  }, {
    sequelize,
    modelName: 'User',
    tableName: 'users',
    timestamps: true,
    defaultScope: {
      attributes: { exclude: SECRET_FIELDS }
    },
    scopes: {
      withSecrets: {}
    },
    indexes: [
      {
        unique: true,
        fields: ['email']
      }
    ]
  });

  return User;
};