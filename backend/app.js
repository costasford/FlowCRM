// The Express app itself. It has no side effects when loaded (it does not
// listen on a port or exit the process), so the test suite can import it.
// server.js is the entry point that checks the environment and starts it.
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const cookieParser = require('cookie-parser');

// Import database
const { sequelize } = require('./models');
const { blanksToNull } = require('./middleware/cleanBody');

// Import routes
const authRoutes = require('./routes/auth');
const contactRoutes = require('./routes/contacts');
const propertyRoutes = require('./routes/properties');
const unitRoutes = require('./routes/units');
const leaseRoutes = require('./routes/leases');
const maintenanceRoutes = require('./routes/maintenance');
const dealRoutes = require('./routes/deals');
const activityRoutes = require('./routes/activities');
const taskRoutes = require('./routes/tasks');
const userRoutes = require('./routes/users');
const leadScoreRoutes = require('./routes/leadscores');

const app = express();

// Trust the Caddy reverse proxy in front of this container for correct client IPs
app.set('trust proxy', 1);

// Security middleware
app.use(helmet());

// CORS configuration. The frontend is served from costasford.com/FlowCRM
// (GitHub Pages behind a custom domain); costasford.github.io is the old
// address and stays for anything still cached. FRONTEND_URL can add more
// origins as a comma-separated list.
const allowedOrigins = [
  'http://localhost:3000',
  'http://localhost:5173', // Vite dev server
  'https://costasford.com',
  'https://costasford.github.io',
  ...(process.env.FRONTEND_URL || '').split(',').map((origin) => origin.trim())
].filter(Boolean);

app.use(cors({
  origin: allowedOrigins,
  credentials: true
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  // 100 was too low for real interactive use - a single dashboard load
  // alone fires 5+ requests, so normal browsing across a few pages
  // exhausted this within a couple minutes for any visitor, not just
  // heavy testing.
  max: 500,
  message: 'Too many requests from this IP, please try again later.'
});
app.use('/api/', limiter);

// Sign-in, sign-up and password reset get a much tighter limit than the rest
// of the API, so passwords cannot be guessed at speed. AUTH_RATE_LIMIT_MAX
// exists so the test suite can turn the limit down and prove it works.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: () => parseInt(process.env.AUTH_RATE_LIMIT_MAX, 10) || 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please wait a few minutes and try again.' }
});
app.use(['/api/auth/login', '/api/auth/register', '/api/auth/forgot-password', '/api/auth/reset-password'], authLimiter);

// Logging (quiet under test)
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('combined'));
}

// Cookie parsing middleware
app.use(cookieParser());

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(blanksToNull);

// Health check endpoint
// Reports unhealthy (503) when the database cannot be reached, so a container
// health check or uptime monitor sees a real outage.
app.get('/health', async (req, res) => {
  try {
    await sequelize.authenticate();
    res.status(200).json({
      status: 'OK',
      database: 'up',
      timestamp: new Date().toISOString(),
      uptime: process.uptime()
    });
  } catch (error) {
    res.status(503).json({
      status: 'unavailable',
      database: 'down',
      timestamp: new Date().toISOString()
    });
  }
});

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/contacts', contactRoutes);
app.use('/api/properties', propertyRoutes);
app.use('/api/units', unitRoutes);
app.use('/api/leases', leaseRoutes);
app.use('/api/maintenance', maintenanceRoutes);
app.use('/api/deals', dealRoutes);
app.use('/api/activities', activityRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/users', userRoutes);
app.use('/api/leadscores', leadScoreRoutes);

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({ 
    error: 'Endpoint not found',
    method: req.method,
    url: req.originalUrl 
  });
});

// Global error handler
app.use((error, req, res, next) => {
  console.error('Error:', error);
  
  if (error.name === 'SequelizeValidationError') {
    return res.status(400).json({
      error: 'Validation error',
      details: error.errors.map(e => e.message)
    });
  }
  
  if (error.name === 'SequelizeUniqueConstraintError') {
    return res.status(409).json({
      error: 'Duplicate entry',
      field: error.errors[0]?.path
    });
  }
  
  res.status(500).json({ 
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? error.message : 'Something went wrong'
  });
});

module.exports = app;
