// ===========================================
// Sanjeevani Care Backend - Entry Point
// ===========================================

import express, { Application } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { config, validateConfig } from './config/env';
import { initializeFirebase } from './config/firebase';
import { logger } from './utils/logger';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import routes from './routes';

// Validate environment configuration
validateConfig();

// Initialize Firebase
initializeFirebase();

// Create Express app
const app: Application = express();

// ===========================================
// Security Middleware
// ===========================================

// Helmet - security headers
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

// CORS - allow frontend origins
app.use(cors({
  origin: config.allowedOrigins,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: config.rateLimitWindowMs,
  max: config.rateLimitMaxRequests,
  message: {
    success: false,
    error: 'Too many requests, please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(limiter);

// ===========================================
// Body Parsing
// ===========================================

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ===========================================
// Request Logging
// ===========================================

app.use((req, res, next) => {
  const start = Date.now();
  
  res.on('finish', () => {
    const duration = Date.now() - start;
    logger.http(`${req.method} ${req.path} ${res.statusCode} - ${duration}ms`);
  });
  
  next();
});

// ===========================================
// Routes
// ===========================================

app.use(routes);

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    name: 'Sanjeevani Care API',
    version: '1.0.0',
    status: 'running',
    documentation: '/api-docs', // Future: Add Swagger
    health: '/health',
  });
});

// ===========================================
// Error Handling
// ===========================================

app.use(notFoundHandler);
app.use(errorHandler);

// ===========================================
// Start Server
// ===========================================

const PORT = config.port;

app.listen(PORT, () => {
  logger.info(`
╔══════════════════════════════════════════════════════════╗
║                                                          ║
║   🏥 Sanjeevani Care API Server                          ║
║                                                          ║
║   Environment: ${config.nodeEnv.padEnd(40)}║
║   Port:        ${PORT.toString().padEnd(40)}║
║   Health:      http://localhost:${PORT}/health              ║
║                                                          ║
╚══════════════════════════════════════════════════════════╝
  `);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received. Shutting down gracefully...');
  process.exit(0);
});

process.on('SIGINT', () => {
  logger.info('SIGINT received. Shutting down gracefully...');
  process.exit(0);
});

export default app;
