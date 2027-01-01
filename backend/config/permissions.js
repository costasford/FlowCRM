'use strict';

/**
 * Roles and permissions: the single place the backend decides who may do what.
 * The frontend keeps a matching copy in frontend/src/utils/permissions.js so it
 * can hide buttons, but the checks that count are the ones made here.
 *
 *   admin    everything, including managing users
 *   manager  every record; may see the user list but not change it
 *   agent    may read every record and create or edit contacts, deals, tasks,
 *            activities and maintenance requests; may not delete anything,
 *            change properties, units or leases, or give a task to someone else
 */

const ROLES = ['admin', 'manager', 'agent'];
const DEFAULT_ROLE = 'agent';

// 'user' is a legacy role name still present in the database enum. It always
// meant the lowest level of access, so it is treated as an agent.
const normalizeRole = (role) => (role === 'user' ? 'agent' : role);

const RESOURCES = ['properties', 'units', 'leases', 'maintenance', 'contacts', 'deals', 'tasks', 'activities'];
const all = (actions) => RESOURCES.flatMap((resource) => actions.map((action) => `${resource}.${action}`));

const ROLE_PERMISSIONS = {
  admin: [...all(['view', 'create', 'edit', 'delete']), 'tasks.assign', 'users.view', 'users.manage'],
  manager: [...all(['view', 'create', 'edit', 'delete']), 'tasks.assign', 'users.view'],
  agent: [
    ...all(['view']),
    'contacts.create', 'contacts.edit',
    'deals.create', 'deals.edit',
    'tasks.create', 'tasks.edit',
    'activities.create', 'activities.edit',
    'maintenance.create', 'maintenance.edit'
  ]
};

const hasPermission = (role, permission) =>
  (ROLE_PERMISSIONS[normalizeRole(role)] || []).includes(permission);

module.exports = { ROLES, DEFAULT_ROLE, ROLE_PERMISSIONS, normalizeRole, hasPermission };
