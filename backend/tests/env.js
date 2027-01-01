'use strict';

// Runs before every test file. The defaults match the throwaway database that
// `npm run test:db` starts, and the one CI provides; override with env vars.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-only-secret-that-is-at-least-32-characters';
process.env.DB_HOST = process.env.DB_HOST || '127.0.0.1';
process.env.DB_PORT = process.env.DB_PORT || '55432';
process.env.DB_USER = process.env.DB_USER || 'flowcrm_test';
process.env.DB_PASSWORD = process.env.DB_PASSWORD || 'flowcrm_test';
process.env.DB_NAME_TEST = process.env.DB_NAME_TEST || 'flowcrm_test';
process.env.DEMO_ACCOUNT_EMAIL = 'demo@example.test';
process.env.APP_TIMEZONE = 'UTC';
// High enough that ordinary tests never hit it; rateLimit.test.js lowers it.
process.env.AUTH_RATE_LIMIT_MAX = process.env.AUTH_RATE_LIMIT_MAX || '1000';
