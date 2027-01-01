import api, { changeOwnPassword } from './apiClient';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';
api.defaults.baseURL = API_BASE_URL;

// Connection test utility for fetch-based requests
export const testConnection = async () => {
  try {
    const response = await fetch(`${API_BASE_URL}/auth/me`, {
      method: 'GET',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' }
    });
    return {
      connected: true,
      status: response.status,
      message: response.status === 401 ? 'Server is responding (authentication endpoint working)' : 'Server connected successfully'
    };
  } catch (error) {
    // Handle fetch-specific errors
    let errorMessage = 'Network error occurred. Please check your connection and try again.';
    
    if (error.name === 'TypeError' && error.message.includes('Failed to fetch')) {
      errorMessage = 'Unable to connect to server. Please check your internet connection and try again.';
    } else if (error.name === 'TypeError' && error.message.includes('NetworkError')) {
      errorMessage = 'Network error occurred. Please try again later.';
    } else if (error.message) {
      errorMessage = `Connection failed: ${error.message}`;
    }
    
    return {
      connected: false,
      error: errorMessage,
      details: error.message || 'Unknown network error'
    };
  }
};

// API implementations
export const authAPI = {
  login: (email, password) => api.post('/auth/login', { email, password }),
  register: (userData) => api.post('/auth/register', userData),
  getCurrentUser: () => api.get('/auth/me'),
  testConnection,
};

export const usersAPI = {
  getAll: (params) => api.get('/users', { params }),
  getById: (id) => api.get(`/users/${id}`),
  create: (userData) => api.post('/users', userData),
  update: (id, userData) => (userData.password && userData.currentPassword
    ? changeOwnPassword(id, userData) : api.put(`/users/${id}`, userData)),
  activate: (id) => api.put(`/users/${id}/activate`),
  deactivate: (id) => api.put(`/users/${id}/deactivate`),
  delete: (id) => api.delete(`/users/${id}`),
};

export const propertiesAPI = {
  getAll: (params) => api.get('/properties', { params }),
  getById: (id) => api.get(`/properties/${id}`),
  getSummary: () => api.get('/properties/summary'),
  create: (data) => api.post('/properties', data),
  update: (id, data) => api.put(`/properties/${id}`, data),
  delete: (id) => api.delete(`/properties/${id}`),
};

export const unitsAPI = {
  getAll: (params) => api.get('/units', { params }),
  create: (data) => api.post('/units', data),
  update: (id, data) => api.put(`/units/${id}`, data),
  delete: (id) => api.delete(`/units/${id}`),
};

export const leasesAPI = {
  getAll: (params) => api.get('/leases', { params }),
  getById: (id) => api.get(`/leases/${id}`),
  getRentRoll: (params) => api.get('/leases/rent-roll', { params }),
  create: (data) => api.post('/leases', data),
  update: (id, data) => api.put(`/leases/${id}`, data),
  end: (id, endDate) => api.post(`/leases/${id}/end`, { endDate }),
  delete: (id) => api.delete(`/leases/${id}`),
};

export const maintenanceAPI = {
  getAll: (params) => api.get('/maintenance', { params }),
  getById: (id) => api.get(`/maintenance/${id}`),
  create: (data) => api.post('/maintenance', data),
  update: (id, data) => api.put(`/maintenance/${id}`, data),
  delete: (id) => api.delete(`/maintenance/${id}`),
};

export const contactsAPI = {
  getAll: (params) => api.get('/contacts', { params }),
  getById: (id) => api.get(`/contacts/${id}`),
  create: (contactData) => api.post('/contacts', contactData),
  update: (id, contactData) => api.put(`/contacts/${id}`, contactData),
  delete: (id) => api.delete(`/contacts/${id}`),
};

export const dealsAPI = {
  getAll: (params) => api.get('/deals', { params }),
  getById: (id) => api.get(`/deals/${id}`),
  create: (dealData) => api.post('/deals', dealData),
  update: (id, dealData) => api.put(`/deals/${id}`, dealData),
  updateStage: (id, stage) => api.put(`/deals/${id}/stage`, { stage }),
  delete: (id) => api.delete(`/deals/${id}`),
  getPipeline: () => api.get('/deals/pipeline'),
};

export const tasksAPI = {
  getAll: (params) => api.get('/tasks', { params }),
  getById: (id) => api.get(`/tasks/${id}`),
  create: (taskData) => api.post('/tasks', taskData),
  update: (id, taskData) => api.put(`/tasks/${id}`, taskData),
  complete: (id) => api.put(`/tasks/${id}/complete`),
  delete: (id) => api.delete(`/tasks/${id}`),
  getDashboard: () => api.get('/tasks/dashboard'),
};

export const activitiesAPI = {
  getAll: (params) => api.get('/activities', { params }),
  getById: (id) => api.get(`/activities/${id}`),
  create: (activityData) => api.post('/activities', activityData),
  update: (id, activityData) => api.put(`/activities/${id}`, activityData),
  delete: (id) => api.delete(`/activities/${id}`),
  getTimeline: (params) => api.get('/activities/timeline', { params }),
};

export const leadScoresAPI = {
  getAll: (params) => api.get('/leadscores', { params }),
  getById: (id) => api.get(`/leadscores/${id}`),
  getByContact: (contactId) => api.get(`/leadscores/contact/${contactId}`),
  create: (scoreData) => api.post('/leadscores', scoreData),
  update: (id, scoreData) => api.put(`/leadscores/${id}`, scoreData),
  updateByContact: (contactId, scoreData) => api.put(`/leadscores/contact/${contactId}`, scoreData),
  recalculate: () => api.post('/leadscores/recalculate'),
  getAnalytics: () => api.get('/leadscores/analytics'),
  delete: (id) => api.delete(`/leadscores/${id}`),
};

export default api;