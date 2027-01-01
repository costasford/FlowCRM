// Mock API for testing

const mockAPI = {
  get: jest.fn(),
  post: jest.fn(),
  put: jest.fn(),
  delete: jest.fn(),
};

export const tasksAPI = {
  getAll: jest.fn(() => Promise.resolve({ data: [] })),
  create: jest.fn(() => Promise.resolve({ data: {} })),
  update: jest.fn(() => Promise.resolve({ data: {} })),
  delete: jest.fn(() => Promise.resolve()),
  getDashboard: jest.fn(() => Promise.resolve({ stats: {}, recentTasks: [] })),
};

export const dealsAPI = {
  getAll: jest.fn(() => Promise.resolve({ data: [] })),
  create: jest.fn(() => Promise.resolve({ data: {} })),
  update: jest.fn(() => Promise.resolve({ data: {} })),
  delete: jest.fn(() => Promise.resolve()),
  getPipeline: jest.fn(() => Promise.resolve({ stats: {}, pipeline: [] })),
};

export const contactsAPI = {
  getAll: jest.fn(() => Promise.resolve({ data: [] })),
  create: jest.fn(() => Promise.resolve({ data: {} })),
  update: jest.fn(() => Promise.resolve({ data: {} })),
  delete: jest.fn(() => Promise.resolve()),
};

export const activitiesAPI = {
  getAll: jest.fn(() => Promise.resolve({ data: [] })),
  create: jest.fn(() => Promise.resolve({ data: {} })),
  update: jest.fn(() => Promise.resolve({ data: {} })),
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