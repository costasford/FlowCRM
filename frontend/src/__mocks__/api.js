// Mock API for testing

const mockAPI = {
  get: jest.fn(),
  post: jest.fn(),
  put: jest.fn(),
  delete: jest.fn(),
};

export const authAPI = {
  login: jest.fn(() => Promise.resolve({ token: 'token', user: {} })),
  getCurrentUser: jest.fn(() => Promise.resolve({ user: {} })),
};

export const usersAPI = {
  getAll: jest.fn(() => Promise.resolve({ users: [] })),
  create: jest.fn(() => Promise.resolve({ user: {} })),
  update: jest.fn(() => Promise.resolve({ user: {} })),
  activate: jest.fn(() => Promise.resolve({ user: {} })),
  deactivate: jest.fn(() => Promise.resolve({ user: {} })),
};

export const tasksAPI = {
  getAll: jest.fn(() => Promise.resolve({ tasks: [] })),
  create: jest.fn(() => Promise.resolve({ task: {} })),
  update: jest.fn(() => Promise.resolve({ task: {} })),
  complete: jest.fn(() => Promise.resolve({ task: {} })),
  delete: jest.fn(() => Promise.resolve()),
  getDashboard: jest.fn(() => Promise.resolve({ stats: {}, recentTasks: [] })),
};

export const dealsAPI = {
  getAll: jest.fn(() => Promise.resolve({ deals: [] })),
  getById: jest.fn(() => Promise.resolve({ deal: {} })),
  create: jest.fn(() => Promise.resolve({ deal: {} })),
  update: jest.fn(() => Promise.resolve({ deal: {} })),
  updateStage: jest.fn(() => Promise.resolve({ deal: {} })),
  delete: jest.fn(() => Promise.resolve()),
  getPipeline: jest.fn(() => Promise.resolve({ stats: {}, pipeline: [] })),
};

export const contactsAPI = {
  getAll: jest.fn(() => Promise.resolve({ contacts: [] })),
  getById: jest.fn(() => Promise.resolve({ contact: {} })),
  create: jest.fn(() => Promise.resolve({ contact: {} })),
  update: jest.fn(() => Promise.resolve({ contact: {} })),
  delete: jest.fn(() => Promise.resolve()),
};

export const activitiesAPI = {
  getAll: jest.fn(() => Promise.resolve({ activities: [] })),
  create: jest.fn(() => Promise.resolve({ activity: {} })),
  update: jest.fn(() => Promise.resolve({ activity: {} })),
  delete: jest.fn(() => Promise.resolve()),
  getTimeline: jest.fn(() => Promise.resolve({ timeline: {}, stats: {} })),
};

export const propertiesAPI = {
  getAll: jest.fn(() => Promise.resolve({ properties: [] })),
  getById: jest.fn(() => Promise.resolve({ property: {} })),
  getSummary: jest.fn(() => Promise.resolve({ summary: {} })),
  create: jest.fn(() => Promise.resolve({ property: {} })),
  update: jest.fn(() => Promise.resolve({ property: {} })),
  delete: jest.fn(() => Promise.resolve()),
};

export const unitsAPI = {
  getAll: jest.fn(() => Promise.resolve({ units: [] })),
  create: jest.fn(() => Promise.resolve({ unit: {} })),
  update: jest.fn(() => Promise.resolve({ unit: {} })),
  delete: jest.fn(() => Promise.resolve()),
};

export const leasesAPI = {
  getAll: jest.fn(() => Promise.resolve({ leases: [] })),
  getRentRoll: jest.fn(() => Promise.resolve({ rows: [], totals: {} })),
  create: jest.fn(() => Promise.resolve({ lease: {} })),
  update: jest.fn(() => Promise.resolve({ lease: {} })),
  end: jest.fn(() => Promise.resolve({ lease: {} })),
  delete: jest.fn(() => Promise.resolve()),
};

export const maintenanceAPI = {
  getAll: jest.fn(() => Promise.resolve({ requests: [] })),
  create: jest.fn(() => Promise.resolve({ request: {} })),
  update: jest.fn(() => Promise.resolve({ request: {} })),
  delete: jest.fn(() => Promise.resolve()),
};

export default mockAPI;