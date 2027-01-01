import axios from 'axios';
import { tokenStorage } from './tokenStorage';

/**
 * The connection to the server: sends the session token with every request,
 * turns failures into messages people can read, and deals with ended sessions.
 * Apart from api.js so it can be tested without a build-time address.
 */
const api = axios.create({
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 10000, // 10 second timeout for better user experience
  withCredentials: true, // Include cookies in all requests
});

// Request interceptor - add auth token to requests
api.interceptors.request.use(
  (config) => {
    const token = tokenStorage.getToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Professional error handling with user-friendly messages
const getErrorMessage = (error) => {
  // Network errors (server unreachable, DNS issues, etc.)
  if (!error.response) {
    if (error.code === 'ERR_NETWORK') {
      return 'Unable to connect to server. Please check your internet connection and try again.';
    }
    if (error.code === 'ENOTFOUND' || error.message.includes('ENOTFOUND')) {
      return 'Server is currently unavailable. Please try again later.';
    }
    return 'Network error occurred. Please check your connection and try again.';
  }

  // HTTP status errors
  const status = error.response.status;
  const serverMessage = error.response.data?.error || error.response.data?.message;

  switch (status) {
    case 400:
      return serverMessage || 'Invalid request. Please check your input and try again.';
    case 401:
      return serverMessage || 'Please sign in and try again.';
    case 403:
      return serverMessage || 'Access denied. You don\'t have permission to perform this action.';
    case 404:
      return serverMessage || 'Service not found. Please contact support if this persists.';
    case 409:
      return serverMessage || 'Conflict occurred. This resource may already exist.';
    case 429:
      return serverMessage || 'Too many requests. Please wait a moment and try again.';
    case 500:
      return 'Server error occurred. Please try again or contact support.';
    case 502:
    case 503:
    case 504:
      return 'Service temporarily unavailable. Please try again in a few minutes.';
    default:
      return serverMessage || `Unexpected error (${status}). Please try again or contact support.`;
  }
};

// Changing your own password ends the session every other request is using.
// While that is under way, a request refused for it waits for the new token.
let passwordChange = null;

// Handle auth errors
api.interceptors.response.use(
  (response) => response.data,
  async (error) => {
    // Add user-friendly error message
    error.userMessage = getErrorMessage(error);
    
    if (error.response?.status === 401) {
      const { config } = error;
      if (passwordChange && !config.changesPassword) await passwordChange;

      // Refused with a token that has been replaced since: the session is fine,
      // so ask again with the current one.
      const token = tokenStorage.getToken();
      const sent = config.headers?.Authorization;
      if (token && sent && sent !== `Bearer ${token}` && !config.retried) {
        return api({ ...config, retried: true });
      }

      tokenStorage.removeToken();
      // Only redirect if not already on login page
      if (window.location.pathname !== '/FlowCRM/login') {
        if (sent) tokenStorage.setSignedOutReason('You were signed out. Please sign in again. If your password was changed, use the new one.');
        window.location.href = '/FlowCRM/login';
      }
    }
    return Promise.reject(error);
  }
);

/** Changes your own password and carries on in the new session the answer brings. */
export const changeOwnPassword = (id, userData) => {
  const change = api.put(`/users/${id}`, userData, { changesPassword: true }).then((response) => {
    if (response.token) tokenStorage.setToken(response.token);
    return response;
  });
  const settled = change.catch(() => {}).then(() => {
    if (passwordChange === settled) passwordChange = null;
  });
  passwordChange = settled;
  return change;
};

export default api;
